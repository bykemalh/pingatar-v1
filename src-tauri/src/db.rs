use crate::error::{AppError, AppResult};
use crate::models::{
    DashboardStats, HistoryImportRecord, HistoryJsonExport, HistoryJsonImport, Host, HostDetail,
    HostImportRecord, HostsJsonExport, HostsJsonImport, ImportExportResult, LatencyPoint,
    MonitorSettings, NoteItem, PingLogEntry, PingMeasurement, PingStatus, RecordedPing,
    SubnetConfig,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, Row};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tokio::task;
use uuid::Uuid;

const MAX_HOSTS: i64 = 500;
const MIN_PING_INTERVAL_SECS: u64 = 1;
const MAX_PING_INTERVAL_SECS: u64 = 300;
const MIN_PAYLOAD_SIZE_BYTES: usize = 8;
const MAX_PAYLOAD_SIZE_BYTES: usize = 1400;

#[derive(Clone)]
pub struct Database {
    connection: Arc<Mutex<Connection>>,
}

#[derive(Debug)]
struct HostSnapshot {
    label: String,
    address: String,
    last_status: PingStatus,
    last_ping_at: Option<i64>,
    down_since: Option<i64>,
    total_pings: i64,
    total_success: i64,
    total_uptime_secs: i64,
    total_downtime_secs: i64,
}

#[derive(Debug)]
struct HistoryRow {
    status: PingStatus,
    latency_ms: Option<f64>,
    ttl: Option<i64>,
    response_ip: Option<String>,
    hostname: Option<String>,
    timestamp: i64,
}

impl Database {
    pub fn new(path: PathBuf) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let connection = Connection::open(path)?;
        connection.pragma_update(None, "journal_mode", "WAL")?;
        connection.pragma_update(None, "foreign_keys", "ON")?;
        connection.pragma_update(None, "synchronous", "NORMAL")?;
        connection.busy_timeout(std::time::Duration::from_millis(1500))?;

        init_schema(&connection)?;

        Ok(Self {
            connection: Arc::new(Mutex::new(connection)),
        })
    }

    async fn run_blocking<F, T>(&self, operation: F) -> AppResult<T>
    where
        F: FnOnce(&mut Connection) -> AppResult<T> + Send + 'static,
        T: Send + 'static,
    {
        let connection = self.connection.clone();
        task::spawn_blocking(move || {
            let mut guard = connection
                .lock()
                .map_err(|_| AppError::DatabaseLockPoisoned)?;
            operation(&mut guard)
        })
        .await?
    }

    pub async fn list_hosts(&self) -> AppResult<Vec<Host>> {
        self.run_blocking(list_hosts_sync).await
    }

    pub async fn get_monitor_settings(&self) -> AppResult<MonitorSettings> {
        self.run_blocking(get_monitor_settings_sync).await
    }

    pub async fn update_monitor_settings(
        &self,
        ping_interval_secs: u64,
        payload_size_bytes: usize,
    ) -> AppResult<MonitorSettings> {
        self.run_blocking(move |connection| {
            update_monitor_settings_sync(connection, ping_interval_secs, payload_size_bytes)
        })
        .await
    }

    pub async fn get_subnet_configs(&self) -> AppResult<Vec<SubnetConfig>> {
        self.run_blocking(get_subnet_configs_sync).await
    }

    pub async fn save_subnet_configs(&self, configs: Vec<SubnetConfig>) -> AppResult<Vec<SubnetConfig>> {
        self.run_blocking(move |connection| save_subnet_configs_sync(connection, configs))
            .await
    }

    pub async fn get_notes(&self) -> AppResult<Vec<NoteItem>> {
        self.run_blocking(get_notes_sync).await
    }

    pub async fn save_notes(&self, notes: Vec<NoteItem>) -> AppResult<Vec<NoteItem>> {
        self.run_blocking(move |connection| save_notes_sync(connection, notes))
            .await
    }

    pub async fn add_host(&self, label: String, address: String) -> AppResult<Host> {
        let clean_address = address.trim().to_string();
        if !is_valid_host_address(&clean_address) {
            return Err(AppError::InvalidHostAddress(clean_address));
        }

        let clean_label = if label.trim().is_empty() {
            clean_address.clone()
        } else {
            label.trim().to_string()
        };

        self.run_blocking(move |connection| add_host_sync(connection, clean_label, clean_address))
            .await
    }

    pub async fn update_host(&self, host_id: String, label: String, address: String) -> AppResult<Host> {
        let clean_address = address.trim().to_string();
        if !is_valid_host_address(&clean_address) {
            return Err(AppError::InvalidHostAddress(clean_address));
        }

        let clean_label = if label.trim().is_empty() {
            clean_address.clone()
        } else {
            label.trim().to_string()
        };

        self.run_blocking(move |connection| {
            update_host_sync(connection, &host_id, clean_label, clean_address)
        })
        .await
    }

    pub async fn delete_host(&self, host_id: String) -> AppResult<()> {
        self.run_blocking(move |connection| {
            connection.execute("DELETE FROM hosts WHERE id = ?1", params![host_id])?;
            Ok(())
        })
        .await
    }

    pub async fn set_host_monitoring(&self, host_id: String, is_monitoring: bool) -> AppResult<Host> {
        self.run_blocking(move |connection| {
            connection.execute(
                "UPDATE hosts SET is_monitoring = ?2, updated_at = ?3 WHERE id = ?1",
                params![host_id, bool_to_int(is_monitoring), now_ts()],
            )?;
            get_host_sync(connection, &host_id)
        })
        .await
    }

    pub async fn set_all_monitoring(&self, is_monitoring: bool) -> AppResult<Vec<Host>> {
        self.run_blocking(move |connection| {
            connection.execute(
                "UPDATE hosts SET is_monitoring = ?1, updated_at = ?2",
                params![bool_to_int(is_monitoring), now_ts()],
            )?;
            list_hosts_sync(connection)
        })
        .await
    }

    pub async fn record_ping(&self, host_id: String, measurement: PingMeasurement) -> AppResult<RecordedPing> {
        self.run_blocking(move |connection| record_ping_sync(connection, &host_id, &measurement))
            .await
    }

    pub async fn get_host_detail(&self, host_id: String) -> AppResult<HostDetail> {
        self.run_blocking(move |connection| get_host_detail_sync(connection, &host_id))
            .await
    }

    pub async fn get_recent_logs(&self, limit: i64) -> AppResult<Vec<PingLogEntry>> {
        self.run_blocking(move |connection| get_recent_logs_sync(connection, limit))
            .await
    }

    pub async fn get_dashboard_stats(&self) -> AppResult<DashboardStats> {
        self.run_blocking(get_dashboard_stats_sync).await
    }

    pub async fn export_hosts_json(&self, path: String) -> AppResult<()> {
        self.run_blocking(move |connection| {
            let hosts = list_hosts_sync(connection)?;
            let payload = HostsJsonExport {
                exported_at: Utc::now().to_rfc3339(),
                hosts,
            };
            ensure_parent_dir(&path)?;
            let json = serde_json::to_string_pretty(&payload)?;
            fs::write(path, json)?;
            Ok(())
        })
        .await
    }

    pub async fn export_hosts_csv(&self, path: String) -> AppResult<()> {
        self.run_blocking(move |connection| {
            let hosts = list_hosts_sync(connection)?;
            ensure_parent_dir(&path)?;
            let mut writer = csv::Writer::from_path(path)?;
            for host in hosts {
                writer.serialize(host)?;
            }
            writer.flush()?;
            Ok(())
        })
        .await
    }

    pub async fn export_history_json(&self, path: String) -> AppResult<()> {
        self.run_blocking(move |connection| {
            let history = get_recent_logs_sync(connection, i64::MAX)?;
            let payload = HistoryJsonExport {
                exported_at: Utc::now().to_rfc3339(),
                history,
            };
            ensure_parent_dir(&path)?;
            let json = serde_json::to_string_pretty(&payload)?;
            fs::write(path, json)?;
            Ok(())
        })
        .await
    }

    pub async fn export_history_csv(&self, path: String) -> AppResult<()> {
        self.run_blocking(move |connection| {
            let history = get_recent_logs_sync(connection, i64::MAX)?;
            ensure_parent_dir(&path)?;
            let mut writer = csv::Writer::from_path(path)?;
            for record in history {
                writer.serialize(record)?;
            }
            writer.flush()?;
            Ok(())
        })
        .await
    }

    pub async fn import_hosts_json(&self, path: String) -> AppResult<ImportExportResult> {
        self.run_blocking(move |connection| {
            let content = fs::read_to_string(path)?;
            let parsed: HostsJsonImport = serde_json::from_str(&content)?;
            let hosts = match parsed {
                HostsJsonImport::Plain(hosts) => hosts,
                HostsJsonImport::Wrapped { hosts } => hosts,
            };
            import_hosts_records(connection, hosts)
        })
        .await
    }

    pub async fn import_hosts_csv(&self, path: String) -> AppResult<ImportExportResult> {
        self.run_blocking(move |connection| {
            let mut reader = csv::Reader::from_path(path)?;
            let mut hosts = Vec::<HostImportRecord>::new();
            for entry in reader.deserialize() {
                hosts.push(entry?);
            }
            import_hosts_records(connection, hosts)
        })
        .await
    }

    pub async fn import_history_json(&self, path: String) -> AppResult<ImportExportResult> {
        self.run_blocking(move |connection| {
            let content = fs::read_to_string(path)?;
            let parsed: HistoryJsonImport = serde_json::from_str(&content)?;
            let records = match parsed {
                HistoryJsonImport::Plain(history) => history,
                HistoryJsonImport::Wrapped { history } => history,
            };
            import_history_records(connection, records)
        })
        .await
    }

    pub async fn import_history_csv(&self, path: String) -> AppResult<ImportExportResult> {
        self.run_blocking(move |connection| {
            let mut reader = csv::Reader::from_path(path)?;
            let mut history = Vec::<HistoryImportRecord>::new();
            for entry in reader.deserialize() {
                history.push(entry?);
            }
            import_history_records(connection, history)
        })
        .await
    }

    pub async fn generate_pdf_report(&self, path: String) -> AppResult<()> {
        self.run_blocking(move |connection| {
            let stats = get_dashboard_stats_sync(connection)?;
            let hosts = list_hosts_sync(connection)?;

            let mut lines = Vec::new();
            lines.push("PingATAR Report".to_string());
            lines.push(format!("Generated: {}", Utc::now().to_rfc3339()));
            lines.push(String::new());
            lines.push(format!("Total hosts: {}", stats.total_hosts));
            lines.push(format!("Online hosts: {}", stats.online_count));
            lines.push(format!("Offline hosts: {}", stats.offline_count));
            lines.push(format!("High latency hosts: {}", stats.high_latency_count));
            lines.push(format!("Average latency: {:.2} ms", stats.average_latency_ms));
            lines.push(String::new());
            lines.push("Hosts".to_string());

            for host in hosts.iter().take(35) {
                let latency = host
                    .last_latency_ms
                    .map(|value| format!("{value:.2} ms"))
                    .unwrap_or_else(|| "-".to_string());
                lines.push(format!(
                    "{} ({}) status={} latency={} loss={:.2}%",
                    host.label,
                    host.address,
                    host.last_status.as_str(),
                    latency,
                    host.packet_loss
                ));
            }

            ensure_parent_dir(&path)?;
            write_basic_pdf(path, &lines)?;
            Ok(())
        })
        .await
    }
}

fn init_schema(connection: &Connection) -> AppResult<()> {
    connection.execute_batch(
        "
            CREATE TABLE IF NOT EXISTS hosts (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                address TEXT NOT NULL UNIQUE,
                is_monitoring INTEGER NOT NULL DEFAULT 1,
                last_status TEXT NOT NULL DEFAULT 'unknown',
                last_latency_ms REAL,
                last_ttl INTEGER,
                last_response_ip TEXT,
                last_hostname TEXT,
                packet_loss REAL NOT NULL DEFAULT 0,
                total_pings INTEGER NOT NULL DEFAULT 0,
                total_success INTEGER NOT NULL DEFAULT 0,
                total_uptime_secs INTEGER NOT NULL DEFAULT 0,
                total_downtime_secs INTEGER NOT NULL DEFAULT 0,
                down_since INTEGER,
                last_ping_at INTEGER,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ping_results (
                id TEXT PRIMARY KEY,
                host_id TEXT NOT NULL,
                status TEXT NOT NULL,
                latency_ms REAL,
                ttl INTEGER,
                response_ip TEXT,
                hostname TEXT,
                packet_loss REAL NOT NULL DEFAULT 0,
                error_message TEXT,
                created_at INTEGER NOT NULL,
                FOREIGN KEY(host_id) REFERENCES hosts(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_ping_results_host_timestamp
                ON ping_results(host_id, created_at DESC);

            CREATE INDEX IF NOT EXISTS idx_ping_results_timestamp
                ON ping_results(created_at DESC);

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
        ",
    )?;

    ensure_setting(
        connection,
        "ping_interval_secs",
        &MonitorSettings::default().ping_interval_secs.to_string(),
    )?;
    ensure_setting(
        connection,
        "payload_size_bytes",
        &MonitorSettings::default().payload_size_bytes.to_string(),
    )?;
    ensure_setting(connection, "subnet_configs", "[]")?;
    ensure_setting(connection, "notes", "[]")?;

    Ok(())
}

fn list_hosts_sync(connection: &mut Connection) -> AppResult<Vec<Host>> {
    let mut statement = connection.prepare(
        "
            SELECT
                id,
                label,
                address,
                is_monitoring,
                last_status,
                last_latency_ms,
                last_ttl,
                last_response_ip,
                last_hostname,
                packet_loss,
                total_pings,
                total_success,
                total_uptime_secs,
                total_downtime_secs,
                down_since,
                last_ping_at,
                created_at,
                updated_at
            FROM hosts
            ORDER BY label COLLATE NOCASE ASC
        ",
    )?;

    let rows = statement.query_map([], map_host_row)?;
    let hosts = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(hosts)
}

fn get_host_sync(connection: &mut Connection, host_id: &str) -> AppResult<Host> {
    let host = connection
        .query_row(
            "
                SELECT
                    id,
                    label,
                    address,
                    is_monitoring,
                    last_status,
                    last_latency_ms,
                    last_ttl,
                    last_response_ip,
                    last_hostname,
                    packet_loss,
                    total_pings,
                    total_success,
                    total_uptime_secs,
                    total_downtime_secs,
                    down_since,
                    last_ping_at,
                    created_at,
                    updated_at
                FROM hosts
                WHERE id = ?1
            ",
            params![host_id],
            map_host_row,
        )
        .optional()?
        .ok_or(AppError::HostNotFound)?;

    Ok(host)
}

fn add_host_sync(connection: &mut Connection, label: String, address: String) -> AppResult<Host> {
    let count: i64 = connection.query_row("SELECT COUNT(*) FROM hosts", [], |row| row.get(0))?;
    if count >= MAX_HOSTS {
        return Err(AppError::HostLimitReached);
    }

    let id = Uuid::new_v4().to_string();
    let now = now_ts();

    connection.execute(
        "
            INSERT INTO hosts (
                id,
                label,
                address,
                is_monitoring,
                last_status,
                packet_loss,
                total_pings,
                total_success,
                total_uptime_secs,
                total_downtime_secs,
                created_at,
                updated_at
            ) VALUES (?1, ?2, ?3, 1, 'unknown', 0, 0, 0, 0, 0, ?4, ?4)
        ",
        params![id, label, address, now],
    )?;

    get_host_sync(connection, &id)
}

fn update_host_sync(
    connection: &mut Connection,
    host_id: &str,
    label: String,
    address: String,
) -> AppResult<Host> {
    let now = now_ts();
    let rows = connection.execute(
        "
            UPDATE hosts
            SET
                label = ?2,
                address = ?3,
                updated_at = ?4
            WHERE id = ?1
        ",
        params![host_id, label, address, now],
    )?;

    if rows == 0 {
        return Err(AppError::HostNotFound);
    }

    get_host_sync(connection, host_id)
}

fn record_ping_sync(
    connection: &mut Connection,
    host_id: &str,
    measurement: &PingMeasurement,
) -> AppResult<RecordedPing> {
    let transaction = connection.transaction()?;

    let snapshot = load_host_snapshot(&transaction, host_id)?;

    let mut total_pings = snapshot.total_pings + 1;
    if total_pings < 0 {
        total_pings = 0;
    }

    let mut total_success = snapshot.total_success;
    if measurement.status.is_online() {
        total_success += 1;
    }

    let mut total_uptime_secs = snapshot.total_uptime_secs;
    let mut total_downtime_secs = snapshot.total_downtime_secs;

    if let Some(previous_ping_at) = snapshot.last_ping_at {
        let elapsed = (measurement.timestamp - previous_ping_at).max(0);
        if snapshot.last_status.is_online() {
            total_uptime_secs += elapsed;
        } else if snapshot.last_status.is_offline() {
            total_downtime_secs += elapsed;
        }
    }

    let down_since = if measurement.status.is_online() {
        None
    } else {
        snapshot.down_since.or(Some(measurement.timestamp))
    };

    let packet_loss = if total_pings > 0 {
        (((total_pings - total_success) as f64 / total_pings as f64) * 100.0).clamp(0.0, 100.0)
    } else {
        0.0
    };

    transaction.execute(
        "
            UPDATE hosts
            SET
                last_status = ?2,
                last_latency_ms = ?3,
                last_ttl = ?4,
                last_response_ip = ?5,
                last_hostname = ?6,
                packet_loss = ?7,
                total_pings = ?8,
                total_success = ?9,
                total_uptime_secs = ?10,
                total_downtime_secs = ?11,
                down_since = ?12,
                last_ping_at = ?13,
                updated_at = ?13
            WHERE id = ?1
        ",
        params![
            host_id,
            measurement.status.as_str(),
            measurement.latency_ms,
            measurement.ttl,
            measurement.response_ip,
            measurement.hostname,
            packet_loss,
            total_pings,
            total_success,
            total_uptime_secs,
            total_downtime_secs,
            down_since,
            measurement.timestamp,
        ],
    )?;

    let log_id = Uuid::new_v4().to_string();
    transaction.execute(
        "
            INSERT INTO ping_results (
                id,
                host_id,
                status,
                latency_ms,
                ttl,
                response_ip,
                hostname,
                packet_loss,
                error_message,
                created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
        ",
        params![
            log_id,
            host_id,
            measurement.status.as_str(),
            measurement.latency_ms,
            measurement.ttl,
            measurement.response_ip,
            measurement.hostname,
            packet_loss,
            measurement.error_message,
            measurement.timestamp,
        ],
    )?;

    transaction.commit()?;

    let host = get_host_sync(connection, host_id)?;
    let log = PingLogEntry {
        id: log_id,
        host_id: host_id.to_string(),
        host_label: snapshot.label,
        host_address: snapshot.address,
        status: measurement.status,
        latency_ms: measurement.latency_ms,
        ttl: measurement.ttl,
        response_ip: measurement.response_ip.clone(),
        hostname: measurement.hostname.clone(),
        packet_loss,
        error_message: measurement.error_message.clone(),
        timestamp: measurement.timestamp,
    };

    Ok(RecordedPing { host, log })
}

fn load_host_snapshot(connection: &Connection, host_id: &str) -> AppResult<HostSnapshot> {
    let snapshot = connection
        .query_row(
            "
                SELECT
                    label,
                    address,
                    last_status,
                    last_ping_at,
                    down_since,
                    total_pings,
                    total_success,
                    total_uptime_secs,
                    total_downtime_secs
                FROM hosts
                WHERE id = ?1
            ",
            params![host_id],
            |row| {
                Ok(HostSnapshot {
                    label: row.get::<_, String>(0)?,
                    address: row.get::<_, String>(1)?,
                    last_status: PingStatus::from_db(&row.get::<_, String>(2)?),
                    last_ping_at: row.get::<_, Option<i64>>(3)?,
                    down_since: row.get::<_, Option<i64>>(4)?,
                    total_pings: row.get::<_, i64>(5)?,
                    total_success: row.get::<_, i64>(6)?,
                    total_uptime_secs: row.get::<_, i64>(7)?,
                    total_downtime_secs: row.get::<_, i64>(8)?,
                })
            },
        )
        .optional()?
        .ok_or(AppError::HostNotFound)?;

    Ok(snapshot)
}

fn get_host_detail_sync(connection: &mut Connection, host_id: &str) -> AppResult<HostDetail> {
    let host = get_host_sync(connection, host_id)?;

    let (min_latency_ms, max_latency_ms, avg_latency_ms): (Option<f64>, Option<f64>, Option<f64>) =
        connection.query_row(
            "
                SELECT
                    MIN(latency_ms),
                    MAX(latency_ms),
                    AVG(latency_ms)
                FROM ping_results
                WHERE host_id = ?1 AND latency_ms IS NOT NULL
            ",
            params![host_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )?;

    let latency_history = {
        let mut history_statement = connection.prepare(
            "
                SELECT created_at, latency_ms
                FROM ping_results
                WHERE host_id = ?1 AND latency_ms IS NOT NULL
                ORDER BY created_at DESC
                LIMIT 100
            ",
        )?;

        let mut entries = history_statement
            .query_map(params![host_id], |row| {
                Ok(LatencyPoint {
                    timestamp: row.get::<_, i64>(0)?,
                    latency_ms: row.get::<_, f64>(1)?,
                })
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        entries.reverse();
        entries
    };

    let recent_logs = get_recent_logs_for_host_sync(connection, host_id, 20)?;

    let continuous_downtime_secs = host
        .down_since
        .map(|down_since| (now_ts() - down_since).max(0))
        .unwrap_or(0);

    let total_recorded_secs = host.total_uptime_secs + host.total_downtime_secs;
    let uptime_percentage = if total_recorded_secs > 0 {
        (host.total_uptime_secs as f64 / total_recorded_secs as f64) * 100.0
    } else {
        0.0
    };

    Ok(HostDetail {
        host,
        min_latency_ms,
        max_latency_ms,
        avg_latency_ms,
        continuous_downtime_secs,
        uptime_percentage,
        latency_history,
        recent_logs,
    })
}

fn get_recent_logs_sync(connection: &mut Connection, limit: i64) -> AppResult<Vec<PingLogEntry>> {
    let sanitized_limit = if limit <= 0 { 1 } else { limit };

    let mut statement = connection.prepare(
        "
            SELECT
                pr.id,
                pr.host_id,
                h.label,
                h.address,
                pr.status,
                pr.latency_ms,
                pr.ttl,
                pr.response_ip,
                pr.hostname,
                pr.packet_loss,
                pr.error_message,
                pr.created_at
            FROM ping_results pr
            JOIN hosts h ON h.id = pr.host_id
            ORDER BY pr.created_at DESC
            LIMIT ?1
        ",
    )?;

    let rows = statement.query_map(params![sanitized_limit], map_log_row)?;
    let logs = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(logs)
}

fn get_recent_logs_for_host_sync(
    connection: &mut Connection,
    host_id: &str,
    limit: i64,
) -> AppResult<Vec<PingLogEntry>> {
    let sanitized_limit = if limit <= 0 { 1 } else { limit };

    let mut statement = connection.prepare(
        "
            SELECT
                pr.id,
                pr.host_id,
                h.label,
                h.address,
                pr.status,
                pr.latency_ms,
                pr.ttl,
                pr.response_ip,
                pr.hostname,
                pr.packet_loss,
                pr.error_message,
                pr.created_at
            FROM ping_results pr
            JOIN hosts h ON h.id = pr.host_id
            WHERE pr.host_id = ?1
            ORDER BY pr.created_at DESC
            LIMIT ?2
        ",
    )?;

    let rows = statement.query_map(params![host_id, sanitized_limit], map_log_row)?;
    let logs = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(logs)
}

fn get_dashboard_stats_sync(connection: &mut Connection) -> AppResult<DashboardStats> {
    let hosts = list_hosts_sync(connection)?;
    let total_hosts = hosts.len();

    let online_hosts: Vec<&Host> = hosts
        .iter()
        .filter(|host| host.last_status == PingStatus::Online)
        .collect();
    let online_count = online_hosts.len();
    let offline_count = hosts
        .iter()
        .filter(|host| host.last_status.is_offline())
        .count();
    let high_latency_count = hosts
        .iter()
        .filter(|host| host.last_status == PingStatus::Online)
        .filter(|host| host.last_latency_ms.unwrap_or(0.0) > 100.0)
        .count();

    let average_latency_ms = if online_count == 0 {
        0.0
    } else {
        let total_latency: f64 = online_hosts
            .iter()
            .filter_map(|host| host.last_latency_ms)
            .sum();
        total_latency / online_count as f64
    };

    Ok(DashboardStats {
        total_hosts,
        online_count,
        average_latency_ms,
        active_alarms: offline_count + high_latency_count,
        offline_count,
        high_latency_count,
    })
}

fn get_monitor_settings_sync(connection: &mut Connection) -> AppResult<MonitorSettings> {
    let default_settings = MonitorSettings::default();
    let interval_raw = read_setting(connection, "ping_interval_secs")?
        .and_then(|value| value.parse::<u64>().ok())
        .unwrap_or(default_settings.ping_interval_secs);
    let payload_raw = read_setting(connection, "payload_size_bytes")?
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(default_settings.payload_size_bytes);

    let sanitized = sanitize_monitor_settings(interval_raw, payload_raw);

    connection.execute(
        "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params!["ping_interval_secs", sanitized.ping_interval_secs.to_string()],
    )?;

    connection.execute(
        "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params!["payload_size_bytes", sanitized.payload_size_bytes.to_string()],
    )?;

    Ok(sanitized)
}

fn update_monitor_settings_sync(
    connection: &mut Connection,
    ping_interval_secs: u64,
    payload_size_bytes: usize,
) -> AppResult<MonitorSettings> {
    let sanitized = sanitize_monitor_settings(ping_interval_secs, payload_size_bytes);

    connection.execute(
        "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params!["ping_interval_secs", sanitized.ping_interval_secs.to_string()],
    )?;

    connection.execute(
        "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params!["payload_size_bytes", sanitized.payload_size_bytes.to_string()],
    )?;

    Ok(sanitized)
}

fn get_subnet_configs_sync(connection: &mut Connection) -> AppResult<Vec<SubnetConfig>> {
    let raw = read_setting(connection, "subnet_configs")?.unwrap_or_else(|| "[]".to_string());

    let parsed = match serde_json::from_str::<Vec<SubnetConfig>>(&raw) {
        Ok(configs) => configs,
        Err(_) => Vec::new(),
    };

    let sanitized = sanitize_subnet_configs(parsed);
    upsert_setting(connection, "subnet_configs", &serde_json::to_string(&sanitized)?)?;

    Ok(sanitized)
}

fn save_subnet_configs_sync(
    connection: &mut Connection,
    configs: Vec<SubnetConfig>,
) -> AppResult<Vec<SubnetConfig>> {
    let sanitized = sanitize_subnet_configs(configs);
    upsert_setting(connection, "subnet_configs", &serde_json::to_string(&sanitized)?)?;
    Ok(sanitized)
}

fn sanitize_subnet_configs(configs: Vec<SubnetConfig>) -> Vec<SubnetConfig> {
    configs
        .into_iter()
        .filter_map(|config| {
            let department_name = config.department_name.trim().to_string();
            let subnet_prefix = config.subnet_prefix.trim().to_string();
            if department_name.is_empty() || subnet_prefix.is_empty() {
                return None;
            }

            let id = if config.id.trim().is_empty() {
                Uuid::new_v4().to_string()
            } else {
                config.id
            };

            let description = config
                .description
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty());

            Some(SubnetConfig {
                id,
                department_name,
                subnet_prefix,
                description,
            })
        })
        .collect()
}

fn get_notes_sync(connection: &mut Connection) -> AppResult<Vec<NoteItem>> {
    let raw = read_setting(connection, "notes")?.unwrap_or_else(|| "[]".to_string());

    let parsed = match serde_json::from_str::<Vec<NoteItem>>(&raw) {
        Ok(notes) => notes,
        Err(_) => Vec::new(),
    };

    let sanitized = sanitize_notes(parsed);
    upsert_setting(connection, "notes", &serde_json::to_string(&sanitized)?)?;

    Ok(sanitized)
}

fn save_notes_sync(connection: &mut Connection, notes: Vec<NoteItem>) -> AppResult<Vec<NoteItem>> {
    let sanitized = sanitize_notes(notes);
    upsert_setting(connection, "notes", &serde_json::to_string(&sanitized)?)?;
    Ok(sanitized)
}

fn sanitize_notes(notes: Vec<NoteItem>) -> Vec<NoteItem> {
    notes
        .into_iter()
        .filter_map(|note| {
            let content = note.content.trim().to_string();
            if content.is_empty() {
                return None;
            }

            let id = if note.id.trim().is_empty() {
                Uuid::new_v4().to_string()
            } else {
                note.id
            };

            let title = if note.title.trim().is_empty() {
                "Not".to_string()
            } else {
                note.title.trim().to_string()
            };

            let created_at = if note.created_at <= 0 {
                now_ts()
            } else {
                note.created_at
            };

            let updated_at = now_ts().max(note.updated_at.max(created_at));

            Some(NoteItem {
                id,
                title,
                content,
                created_at,
                updated_at,
            })
        })
        .collect()
}

fn sanitize_monitor_settings(ping_interval_secs: u64, payload_size_bytes: usize) -> MonitorSettings {
    MonitorSettings {
        ping_interval_secs: ping_interval_secs
            .clamp(MIN_PING_INTERVAL_SECS, MAX_PING_INTERVAL_SECS),
        payload_size_bytes: payload_size_bytes
            .clamp(MIN_PAYLOAD_SIZE_BYTES, MAX_PAYLOAD_SIZE_BYTES),
    }
}

fn import_hosts_records(
    connection: &mut Connection,
    records: Vec<HostImportRecord>,
) -> AppResult<ImportExportResult> {
    let transaction = connection.transaction()?;
    let mut imported = 0usize;
    let mut skipped = 0usize;
    let mut host_count: i64 = transaction.query_row("SELECT COUNT(*) FROM hosts", [], |row| row.get(0))?;

    for record in records {
        let address = record.address.trim().to_string();
        if !is_valid_host_address(&address) {
            skipped += 1;
            continue;
        }

        let label = if record.label.trim().is_empty() {
            address.clone()
        } else {
            record.label.trim().to_string()
        };
        let is_monitoring = record.is_monitoring.unwrap_or(true);
        let now = now_ts();

        let existing_id = transaction
            .query_row(
                "SELECT id FROM hosts WHERE address = ?1",
                params![address],
                |row| row.get::<_, String>(0),
            )
            .optional()?;

        if let Some(existing_id) = existing_id {
            transaction.execute(
                "
                    UPDATE hosts
                    SET label = ?1, is_monitoring = ?2, updated_at = ?3
                    WHERE id = ?4
                ",
                params![label, bool_to_int(is_monitoring), now, existing_id],
            )?;
            imported += 1;
            continue;
        }

        if host_count >= MAX_HOSTS {
            skipped += 1;
            continue;
        }

        let id = Uuid::new_v4().to_string();
        transaction.execute(
            "
                INSERT INTO hosts (
                    id,
                    label,
                    address,
                    is_monitoring,
                    last_status,
                    packet_loss,
                    total_pings,
                    total_success,
                    total_uptime_secs,
                    total_downtime_secs,
                    created_at,
                    updated_at
                ) VALUES (?1, ?2, ?3, ?4, 'unknown', 0, 0, 0, 0, 0, ?5, ?5)
            ",
            params![id, label, address, bool_to_int(is_monitoring), now],
        )?;

        host_count += 1;
        imported += 1;
    }

    transaction.commit()?;

    Ok(ImportExportResult {
        imported,
        skipped,
        message: "Hosts imported successfully".to_string(),
    })
}

fn import_history_records(
    connection: &mut Connection,
    records: Vec<HistoryImportRecord>,
) -> AppResult<ImportExportResult> {
    let transaction = connection.transaction()?;
    let mut imported = 0usize;
    let mut skipped = 0usize;
    let mut host_count: i64 = transaction.query_row("SELECT COUNT(*) FROM hosts", [], |row| row.get(0))?;
    let mut affected_hosts = HashSet::<String>::new();

    for record in records {
        let address = record.host_address.trim().to_string();
        if !is_valid_host_address(&address) {
            skipped += 1;
            continue;
        }

        let resolved_host_id = resolve_or_create_host_for_history(
            &transaction,
            &record,
            &address,
            &mut host_count,
        )?;

        if resolved_host_id.is_empty() {
            skipped += 1;
            continue;
        }

        let timestamp = record.timestamp.unwrap_or_else(now_ts);
        let packet_loss = record.packet_loss.unwrap_or(0.0).clamp(0.0, 100.0);

        transaction.execute(
            "
                INSERT INTO ping_results (
                    id,
                    host_id,
                    status,
                    latency_ms,
                    ttl,
                    response_ip,
                    hostname,
                    packet_loss,
                    error_message,
                    created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            ",
            params![
                Uuid::new_v4().to_string(),
                resolved_host_id,
                record.status.as_str(),
                record.latency_ms,
                record.ttl,
                record.response_ip,
                record.hostname,
                packet_loss,
                record.error_message,
                timestamp,
            ],
        )?;

        affected_hosts.insert(resolved_host_id);
        imported += 1;
    }

    transaction.commit()?;

    for host_id in affected_hosts {
        recalculate_host_metrics(connection, &host_id)?;
    }

    Ok(ImportExportResult {
        imported,
        skipped,
        message: "Ping history imported successfully".to_string(),
    })
}

fn resolve_or_create_host_for_history(
    transaction: &rusqlite::Transaction<'_>,
    record: &HistoryImportRecord,
    address: &str,
    host_count: &mut i64,
) -> AppResult<String> {
    if let Some(host_id) = record.host_id.clone() {
        let found = transaction
            .query_row(
                "SELECT id FROM hosts WHERE id = ?1",
                params![host_id],
                |row| row.get::<_, String>(0),
            )
            .optional()?;

        if let Some(found_id) = found {
            return Ok(found_id);
        }
    }

    let existing = transaction
        .query_row(
            "SELECT id FROM hosts WHERE address = ?1",
            params![address],
            |row| row.get::<_, String>(0),
        )
        .optional()?;

    if let Some(existing_id) = existing {
        return Ok(existing_id);
    }

    if *host_count >= MAX_HOSTS {
        return Ok(String::new());
    }

    let label = record
        .host_label
        .as_ref()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| address.to_string());

    let id = Uuid::new_v4().to_string();
    let now = now_ts();

    transaction.execute(
        "
            INSERT INTO hosts (
                id,
                label,
                address,
                is_monitoring,
                last_status,
                packet_loss,
                total_pings,
                total_success,
                total_uptime_secs,
                total_downtime_secs,
                created_at,
                updated_at
            ) VALUES (?1, ?2, ?3, 0, 'unknown', 0, 0, 0, 0, 0, ?4, ?4)
        ",
        params![id, label, address, now],
    )?;

    *host_count += 1;
    Ok(id)
}

fn recalculate_host_metrics(connection: &Connection, host_id: &str) -> AppResult<()> {
    let mut statement = connection.prepare(
        "
            SELECT
                status,
                latency_ms,
                ttl,
                response_ip,
                hostname,
                created_at
            FROM ping_results
            WHERE host_id = ?1
            ORDER BY created_at ASC
        ",
    )?;

    let rows = statement.query_map(params![host_id], |row| {
        Ok(HistoryRow {
            status: PingStatus::from_db(&row.get::<_, String>(0)?),
            latency_ms: row.get::<_, Option<f64>>(1)?,
            ttl: row.get::<_, Option<i64>>(2)?,
            response_ip: row.get::<_, Option<String>>(3)?,
            hostname: row.get::<_, Option<String>>(4)?,
            timestamp: row.get::<_, i64>(5)?,
        })
    })?;

    let mut total_pings = 0i64;
    let mut total_success = 0i64;
    let mut total_uptime_secs = 0i64;
    let mut total_downtime_secs = 0i64;
    let mut last_status = PingStatus::Unknown;
    let mut last_latency_ms = None;
    let mut last_ttl = None;
    let mut last_response_ip = None;
    let mut last_hostname = None;
    let mut last_ping_at = None;

    let mut previous_timestamp: Option<i64> = None;
    let mut previous_status = PingStatus::Unknown;
    let mut active_down_since: Option<i64> = None;

    for row in rows {
        let row = row?;

        total_pings += 1;
        if row.status.is_online() {
            total_success += 1;
        }

        if let Some(previous_timestamp) = previous_timestamp {
            let elapsed = (row.timestamp - previous_timestamp).max(0);
            if previous_status.is_online() {
                total_uptime_secs += elapsed;
            } else if previous_status.is_offline() {
                total_downtime_secs += elapsed;
            }
        }

        if row.status.is_online() {
            active_down_since = None;
        } else if active_down_since.is_none() {
            active_down_since = Some(row.timestamp);
        }

        last_status = row.status;
        last_latency_ms = row.latency_ms;
        last_ttl = row.ttl;
        last_response_ip = row.response_ip;
        last_hostname = row.hostname;
        last_ping_at = Some(row.timestamp);
        previous_timestamp = Some(row.timestamp);
        previous_status = row.status;
    }

    let down_since = active_down_since;

    let packet_loss = if total_pings > 0 {
        (((total_pings - total_success) as f64 / total_pings as f64) * 100.0).clamp(0.0, 100.0)
    } else {
        0.0
    };

    connection.execute(
        "
            UPDATE hosts
            SET
                last_status = ?2,
                last_latency_ms = ?3,
                last_ttl = ?4,
                last_response_ip = ?5,
                last_hostname = ?6,
                packet_loss = ?7,
                total_pings = ?8,
                total_success = ?9,
                total_uptime_secs = ?10,
                total_downtime_secs = ?11,
                down_since = ?12,
                last_ping_at = ?13,
                updated_at = ?14
            WHERE id = ?1
        ",
        params![
            host_id,
            last_status.as_str(),
            last_latency_ms,
            last_ttl,
            last_response_ip,
            last_hostname,
            packet_loss,
            total_pings,
            total_success,
            total_uptime_secs,
            total_downtime_secs,
            down_since,
            last_ping_at,
            now_ts(),
        ],
    )?;

    Ok(())
}

fn map_host_row(row: &Row<'_>) -> rusqlite::Result<Host> {
    Ok(Host {
        id: row.get::<_, String>(0)?,
        label: row.get::<_, String>(1)?,
        address: row.get::<_, String>(2)?,
        is_monitoring: row.get::<_, i64>(3)? == 1,
        last_status: PingStatus::from_db(&row.get::<_, String>(4)?),
        last_latency_ms: row.get::<_, Option<f64>>(5)?,
        last_ttl: row.get::<_, Option<i64>>(6)?,
        last_response_ip: row.get::<_, Option<String>>(7)?,
        last_hostname: row.get::<_, Option<String>>(8)?,
        packet_loss: row.get::<_, f64>(9)?,
        total_pings: row.get::<_, i64>(10)?,
        total_success: row.get::<_, i64>(11)?,
        total_uptime_secs: row.get::<_, i64>(12)?,
        total_downtime_secs: row.get::<_, i64>(13)?,
        down_since: row.get::<_, Option<i64>>(14)?,
        last_ping_at: row.get::<_, Option<i64>>(15)?,
        created_at: row.get::<_, i64>(16)?,
        updated_at: row.get::<_, i64>(17)?,
    })
}

fn map_log_row(row: &Row<'_>) -> rusqlite::Result<PingLogEntry> {
    Ok(PingLogEntry {
        id: row.get::<_, String>(0)?,
        host_id: row.get::<_, String>(1)?,
        host_label: row.get::<_, String>(2)?,
        host_address: row.get::<_, String>(3)?,
        status: PingStatus::from_db(&row.get::<_, String>(4)?),
        latency_ms: row.get::<_, Option<f64>>(5)?,
        ttl: row.get::<_, Option<i64>>(6)?,
        response_ip: row.get::<_, Option<String>>(7)?,
        hostname: row.get::<_, Option<String>>(8)?,
        packet_loss: row.get::<_, f64>(9)?,
        error_message: row.get::<_, Option<String>>(10)?,
        timestamp: row.get::<_, i64>(11)?,
    })
}

fn ensure_setting(connection: &Connection, key: &str, value: &str) -> AppResult<()> {
    connection.execute(
        "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO NOTHING
        ",
        params![key, value],
    )?;

    Ok(())
}

fn upsert_setting(connection: &Connection, key: &str, value: &str) -> AppResult<()> {
    connection.execute(
        "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params![key, value],
    )?;

    Ok(())
}

fn read_setting(connection: &Connection, key: &str) -> AppResult<Option<String>> {
    let value = connection
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            params![key],
            |row| row.get::<_, String>(0),
        )
        .optional()?;

    Ok(value)
}

fn bool_to_int(value: bool) -> i64 {
    if value {
        1
    } else {
        0
    }
}

fn now_ts() -> i64 {
    Utc::now().timestamp()
}

fn is_valid_host_address(value: &str) -> bool {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return false;
    }

    if trimmed.parse::<std::net::IpAddr>().is_ok() {
        return true;
    }

    if trimmed.eq_ignore_ascii_case("localhost") {
        return true;
    }

    if trimmed.len() > 253 {
        return false;
    }

    trimmed
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '-' || character == '.')
}

fn ensure_parent_dir(path: &str) -> AppResult<()> {
    let path = PathBuf::from(path);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    Ok(())
}

fn write_basic_pdf(path: String, lines: &[String]) -> AppResult<()> {
    let mut stream = String::new();
    stream.push_str("BT\n");
    stream.push_str("/F1 12 Tf\n");
    stream.push_str("50 760 Td\n");

    for (index, line) in lines.iter().enumerate() {
        let escaped = escape_pdf_text(line);
        if index == 0 {
            stream.push_str(&format!("({escaped}) Tj\n"));
        } else {
            stream.push_str("0 -18 Td\n");
            stream.push_str(&format!("({escaped}) Tj\n"));
        }
    }

    stream.push_str("ET\n");

    let object1 = "<< /Type /Catalog /Pages 2 0 R >>".to_string();
    let object2 = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>".to_string();
    let object3 =
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>"
            .to_string();
    let object4 = format!("<< /Length {} >>\nstream\n{}endstream", stream.len(), stream);
    let object5 = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".to_string();

    let mut pdf = String::new();
    pdf.push_str("%PDF-1.4\n");

    let mut offsets = vec![0usize];
    let objects = [object1, object2, object3, object4, object5];

    for (index, object) in objects.iter().enumerate() {
        offsets.push(pdf.len());
        pdf.push_str(&format!("{} 0 obj\n{}\nendobj\n", index + 1, object));
    }

    let start_xref = pdf.len();
    pdf.push_str(&format!("xref\n0 {}\n", objects.len() + 1));
    pdf.push_str("0000000000 65535 f \n");
    for offset in offsets.iter().skip(1) {
        pdf.push_str(&format!("{:010} 00000 n \n", offset));
    }
    pdf.push_str(&format!(
        "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
        objects.len() + 1,
        start_xref
    ));

    fs::write(path, pdf.as_bytes())?;
    Ok(())
}

fn escape_pdf_text(input: &str) -> String {
    input
        .replace('\\', "\\\\")
        .replace('(', "\\(")
        .replace(')', "\\)")
}
