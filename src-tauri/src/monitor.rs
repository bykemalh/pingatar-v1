use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::models::{Host, HostUpdateEvent, MonitorSettings, PingMeasurement, PingStatus};
use crate::session_logger::SessionLogger;
use chrono::Utc;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::net::IpAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};
use surge_ping::{Client, Config, IcmpPacket, PingIdentifier, PingSequence, SurgeError};
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Emitter};
use tokio::net::lookup_host;
use tokio::sync::{Mutex, RwLock};
use tokio::time::sleep;

#[derive(Clone)]
pub struct MonitorService {
    db: Database,
    logger: SessionLogger,
    settings: Arc<RwLock<MonitorSettings>>,
    app_handle: AppHandle,
    tasks: Arc<Mutex<HashMap<String, JoinHandle<()>>>>,
}

impl MonitorService {
    pub fn new(
        db: Database,
        logger: SessionLogger,
        app_handle: AppHandle,
        settings: MonitorSettings,
    ) -> Self {
        Self {
            db,
            logger,
            settings: Arc::new(RwLock::new(settings)),
            app_handle,
            tasks: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub async fn apply_settings(&self, settings: MonitorSettings) {
        let mut guard = self.settings.write().await;
        *guard = settings;
    }

    pub async fn start_enabled_hosts(&self) -> AppResult<()> {
        let hosts = self.db.list_hosts().await?;
        for host in hosts {
            if host.is_monitoring {
                self.spawn_host_loop(host).await;
            }
        }
        Ok(())
    }

    pub async fn start_host(&self, host: Host) {
        if host.is_monitoring {
            self.spawn_host_loop(host).await;
        }
    }

    pub async fn stop_host(&self, host_id: &str) {
        let mut tasks = self.tasks.lock().await;
        if let Some(handle) = tasks.remove(host_id) {
            handle.abort();
        }
    }

    pub async fn stop_all(&self) {
        let mut tasks = self.tasks.lock().await;
        for (_, handle) in tasks.drain() {
            handle.abort();
        }
    }

    pub async fn has_active_tasks(&self) -> bool {
        let tasks = self.tasks.lock().await;
        !tasks.is_empty()
    }

    async fn spawn_host_loop(&self, host: Host) {
        let host_id = host.id.clone();
        let address = host.address.clone();

        {
            let mut tasks = self.tasks.lock().await;
            if let Some(existing_handle) = tasks.remove(&host_id) {
                existing_handle.abort();
            }

            let db = self.db.clone();
            let logger = self.logger.clone();
            let settings = self.settings.clone();
            let app_handle = self.app_handle.clone();
            let running_host_id = host_id.clone();
            let running_address = address.clone();

            let handle = tauri::async_runtime::spawn(async move {
                monitor_host(
                    db,
                    logger,
                    settings,
                    app_handle,
                    running_host_id,
                    running_address,
                )
                .await;
            });

            tasks.insert(host_id, handle);
        }
    }
}

async fn monitor_host(
    db: Database,
    logger: SessionLogger,
    settings: Arc<RwLock<MonitorSettings>>,
    app_handle: AppHandle,
    host_id: String,
    address: String,
) {
    let config = Config::default();
    let client = match Client::new(&config) {
        Ok(client) => client,
        Err(error) => {
            let measurement = PingMeasurement {
                status: PingStatus::Error,
                latency_ms: None,
                ttl: None,
                response_ip: None,
                hostname: None,
                error_message: Some(error.to_string()),
                timestamp: Utc::now().timestamp(),
            };

            if let Ok(recorded) = db.record_ping(host_id, measurement).await {
                let log_entry = recorded.log.clone();
                let payload = HostUpdateEvent {
                    host: recorded.host,
                    log: log_entry.clone(),
                };
                let _ = app_handle.emit("host-updated", payload);
                if let Ok(line) = logger.append_from_ping_log(&log_entry).await {
                    let _ = app_handle.emit("log-line", line);
                }
            }

            return;
        }
    };

    let identifier = PingIdentifier(host_identifier(&host_id));
    let mut sequence: u16 = 0;

    loop {
        let current_settings = *settings.read().await;
        let loop_started_at = Instant::now();
        let measurement = ping_once(
            &client,
            &address,
            identifier,
            sequence,
            current_settings.payload_size_bytes,
        )
        .await;
        sequence = sequence.wrapping_add(1);

        match db.record_ping(host_id.clone(), measurement).await {
            Ok(recorded) => {
                let log_entry = recorded.log.clone();
                let payload = HostUpdateEvent {
                    host: recorded.host,
                    log: log_entry.clone(),
                };
                let _ = app_handle.emit("host-updated", payload);
                if let Ok(line) = logger.append_from_ping_log(&log_entry).await {
                    let _ = app_handle.emit("log-line", line);
                }
            }
            Err(AppError::HostNotFound) => break,
            Err(_) => {}
        }

        let target_interval = Duration::from_secs(current_settings.ping_interval_secs.max(1));
        let elapsed = loop_started_at.elapsed();
        if elapsed < target_interval {
            sleep(target_interval - elapsed).await;
        }
    }
}

async fn ping_once(
    client: &Client,
    address: &str,
    identifier: PingIdentifier,
    sequence: u16,
    payload_size_bytes: usize,
) -> PingMeasurement {
    let timestamp = Utc::now().timestamp();
    let resolved = resolve_target(address).await;

    let (resolved_ip, hostname) = match resolved {
        Ok(result) => result,
        Err(error) => {
            return PingMeasurement {
                status: PingStatus::Error,
                latency_ms: None,
                ttl: None,
                response_ip: None,
                hostname: None,
                error_message: Some(error.to_string()),
                timestamp,
            }
        }
    };

    let mut pinger = client.pinger(resolved_ip, identifier).await;
    pinger.timeout(Duration::from_millis(1200));
    let payload = vec![0_u8; payload_size_bytes.max(1)];

    match pinger.ping(PingSequence(sequence), &payload).await {
        Ok((packet, duration)) => {
            let (response_ip, ttl) = packet_summary(packet);
            PingMeasurement {
                status: PingStatus::Online,
                latency_ms: Some(duration.as_secs_f64() * 1000.0),
                ttl,
                response_ip: Some(response_ip),
                hostname,
                error_message: None,
                timestamp,
            }
        }
        Err(SurgeError::Timeout { .. }) => PingMeasurement {
            status: PingStatus::Timeout,
            latency_ms: None,
            ttl: None,
            response_ip: Some(resolved_ip.to_string()),
            hostname,
            error_message: Some("timeout".to_string()),
            timestamp,
        },
        Err(error) => PingMeasurement {
            status: PingStatus::Error,
            latency_ms: None,
            ttl: None,
            response_ip: Some(resolved_ip.to_string()),
            hostname,
            error_message: Some(error.to_string()),
            timestamp,
        },
    }
}

fn packet_summary(packet: IcmpPacket) -> (String, Option<i64>) {
    match packet {
        IcmpPacket::V4(packet_v4) => (
            IpAddr::V4(packet_v4.get_source()).to_string(),
            packet_v4.get_ttl().map(i64::from),
        ),
        IcmpPacket::V6(packet_v6) => (
            IpAddr::V6(packet_v6.get_source()).to_string(),
            Some(i64::from(packet_v6.get_max_hop_limit())),
        ),
    }
}

async fn resolve_target(address: &str) -> AppResult<(IpAddr, Option<String>)> {
    if let Ok(ip_address) = address.parse::<IpAddr>() {
        return Ok((ip_address, None));
    }

    let mut results = lookup_host((address, 0))
        .await
        .map_err(|_| AppError::InvalidHostAddress(address.to_string()))?;

    if let Some(socket_address) = results.next() {
        return Ok((socket_address.ip(), Some(address.to_string())));
    }

    Err(AppError::InvalidHostAddress(address.to_string()))
}

fn host_identifier(host_id: &str) -> u16 {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    host_id.hash(&mut hasher);
    (hasher.finish() & 0xFFFF) as u16
}
