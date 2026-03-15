use crate::error::AppResult;
use crate::models::{LogSessionInfo, PingLogEntry, SessionLogLine};
use chrono::{DateTime, Utc};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio::task;
use uuid::Uuid;

#[derive(Clone)]
pub struct SessionLogger {
    logs_dir: PathBuf,
    state: Arc<Mutex<LoggerState>>,
}

#[derive(Clone)]
struct LoggerState {
    active_session: LogSessionInfo,
    active_path: PathBuf,
}

impl SessionLogger {
    pub fn new(app_data_dir: PathBuf) -> AppResult<Self> {
        let logs_dir = app_data_dir.join("session-logs");
        fs::create_dir_all(&logs_dir)?;

        let (active_session, active_path) = create_session_file(&logs_dir)?;

        Ok(Self {
            logs_dir,
            state: Arc::new(Mutex::new(LoggerState {
                active_session,
                active_path,
            })),
        })
    }

    pub async fn rotate_session(&self) -> AppResult<LogSessionInfo> {
        let logs_dir = self.logs_dir.clone();
        let (active_session, active_path) = task::spawn_blocking(move || create_session_file(&logs_dir)).await??;

        let mut state = self.state.lock().await;
        state.active_session = active_session.clone();
        state.active_path = active_path;

        Ok(active_session)
    }

    pub async fn active_session(&self) -> LogSessionInfo {
        let state = self.state.lock().await;
        state.active_session.clone()
    }

    pub async fn append_from_ping_log(&self, log: &PingLogEntry) -> AppResult<SessionLogLine> {
        let (session, path) = self.snapshot().await;
        let line = SessionLogLine {
            session_id: session.session_id,
            timestamp: log.timestamp,
            host_label: log.host_label.clone(),
            host_address: log.host_address.clone(),
            status: log.status,
            latency_ms: log.latency_ms,
            ttl: log.ttl,
            packet_loss: log.packet_loss,
            error_message: log.error_message.clone(),
            message: format_log_message(log),
        };
        let encoded = serde_json::to_string(&line)?;

        task::spawn_blocking(move || append_json_line(path, encoded)).await??;

        Ok(line)
    }

    pub async fn read_recent_lines(&self, limit: usize) -> AppResult<Vec<SessionLogLine>> {
        let (_, path) = self.snapshot().await;
        let selected_limit = limit.max(1);

        task::spawn_blocking(move || read_recent_lines_sync(path, selected_limit)).await?
    }

    async fn snapshot(&self) -> (LogSessionInfo, PathBuf) {
        let state = self.state.lock().await;
        (state.active_session.clone(), state.active_path.clone())
    }
}

fn create_session_file(logs_dir: &Path) -> AppResult<(LogSessionInfo, PathBuf)> {
    let session_id = Uuid::new_v4().to_string();
    let started_at = Utc::now().timestamp();
    let timestamp_part = Utc::now().format("%Y%m%d-%H%M%S").to_string();
    let short_id = session_id.chars().take(8).collect::<String>();
    let file_name = format!("ping-session-{timestamp_part}-{short_id}.txt");
    let file_path = logs_dir.join(&file_name);

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&file_path)?;
    writeln!(file, "# PingATAR Session: {session_id}")?;
    writeln!(file, "# Started At: {}", Utc::now().to_rfc3339())?;

    let info = LogSessionInfo {
        session_id,
        file_name,
        file_path: file_path.to_string_lossy().to_string(),
        started_at,
    };

    Ok((info, file_path))
}

fn append_json_line(path: PathBuf, encoded: String) -> AppResult<()> {
    let mut file = OpenOptions::new().create(true).append(true).open(path)?;
    writeln!(file, "{encoded}")?;
    Ok(())
}

fn read_recent_lines_sync(path: PathBuf, limit: usize) -> AppResult<Vec<SessionLogLine>> {
    if !path.exists() {
        return Ok(Vec::new());
    }

    let raw = fs::read_to_string(path)?;
    let mut lines = Vec::<SessionLogLine>::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with('{') {
            continue;
        }
        if let Ok(parsed) = serde_json::from_str::<SessionLogLine>(trimmed) {
            lines.push(parsed);
        }
    }

    if lines.len() > limit {
        let split_index = lines.len() - limit;
        lines = lines.split_off(split_index);
    }

    Ok(lines)
}

fn format_log_message(log: &PingLogEntry) -> String {
    let timestamp = format_timestamp(log.timestamp);
    let latency = log
        .latency_ms
        .map(|value| format!("{value:.2}ms"))
        .unwrap_or_else(|| "-".to_string());
    let ttl = log
        .ttl
        .map(|value| value.to_string())
        .unwrap_or_else(|| "-".to_string());
    let error = log.error_message.clone().unwrap_or_else(|| "-".to_string());

    format!(
        "[{timestamp}] {} ({}) status={} latency={} ttl={} loss={:.2}% error={}",
        log.host_label,
        log.host_address,
        log.status.as_str(),
        latency,
        ttl,
        log.packet_loss,
        error
    )
}

fn format_timestamp(timestamp: i64) -> String {
    if let Some(date_time) = DateTime::<Utc>::from_timestamp(timestamp, 0) {
        return date_time.to_rfc3339();
    }

    Utc::now().to_rfc3339()
}
