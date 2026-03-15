use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum PingStatus {
    #[default]
    Unknown,
    Online,
    Timeout,
    Error,
}

impl PingStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unknown => "unknown",
            Self::Online => "online",
            Self::Timeout => "timeout",
            Self::Error => "error",
        }
    }

    pub fn from_db(value: &str) -> Self {
        match value {
            "online" => Self::Online,
            "timeout" => Self::Timeout,
            "error" => Self::Error,
            _ => Self::Unknown,
        }
    }

    pub fn is_online(self) -> bool {
        matches!(self, Self::Online)
    }

    pub fn is_offline(self) -> bool {
        matches!(self, Self::Timeout | Self::Error)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Host {
    pub id: String,
    pub label: String,
    pub address: String,
    pub is_monitoring: bool,
    pub last_status: PingStatus,
    pub last_latency_ms: Option<f64>,
    pub last_ttl: Option<i64>,
    pub last_response_ip: Option<String>,
    pub last_hostname: Option<String>,
    pub packet_loss: f64,
    pub total_pings: i64,
    pub total_success: i64,
    pub total_uptime_secs: i64,
    pub total_downtime_secs: i64,
    pub down_since: Option<i64>,
    pub last_ping_at: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub total_hosts: usize,
    pub online_count: usize,
    pub average_latency_ms: f64,
    pub active_alarms: usize,
    pub offline_count: usize,
    pub high_latency_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PingLogEntry {
    pub id: String,
    pub host_id: String,
    pub host_label: String,
    pub host_address: String,
    pub status: PingStatus,
    pub latency_ms: Option<f64>,
    pub ttl: Option<i64>,
    pub response_ip: Option<String>,
    pub hostname: Option<String>,
    pub packet_loss: f64,
    pub error_message: Option<String>,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LatencyPoint {
    pub timestamp: i64,
    pub latency_ms: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostDetail {
    pub host: Host,
    pub min_latency_ms: Option<f64>,
    pub max_latency_ms: Option<f64>,
    pub avg_latency_ms: Option<f64>,
    pub continuous_downtime_secs: i64,
    pub uptime_percentage: f64,
    pub latency_history: Vec<LatencyPoint>,
    pub recent_logs: Vec<PingLogEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddHostPayload {
    pub label: String,
    pub address: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateHostPayload {
    pub host_id: String,
    pub label: String,
    pub address: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorSettings {
    pub ping_interval_secs: u64,
    pub payload_size_bytes: usize,
}

impl Default for MonitorSettings {
    fn default() -> Self {
        Self {
            ping_interval_secs: 2,
            payload_size_bytes: 56,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateMonitorSettingsPayload {
    pub ping_interval_secs: u64,
    pub payload_size_bytes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubnetConfig {
    pub id: String,
    pub department_name: String,
    pub subnet_prefix: String,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveSubnetConfigsPayload {
    pub configs: Vec<SubnetConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteItem {
    pub id: String,
    pub title: String,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveNotesPayload {
    pub notes: Vec<NoteItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportExportResult {
    pub imported: usize,
    pub skipped: usize,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostUpdateEvent {
    pub host: Host,
    pub log: PingLogEntry,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogSessionInfo {
    pub session_id: String,
    pub file_name: String,
    pub file_path: String,
    pub started_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionLogLine {
    pub session_id: String,
    pub timestamp: i64,
    pub host_label: String,
    pub host_address: String,
    pub status: PingStatus,
    pub latency_ms: Option<f64>,
    pub ttl: Option<i64>,
    pub packet_loss: f64,
    pub error_message: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone)]
pub struct PingMeasurement {
    pub status: PingStatus,
    pub latency_ms: Option<f64>,
    pub ttl: Option<i64>,
    pub response_ip: Option<String>,
    pub hostname: Option<String>,
    pub error_message: Option<String>,
    pub timestamp: i64,
}

#[derive(Debug, Clone)]
pub struct RecordedPing {
    pub host: Host,
    pub log: PingLogEntry,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostImportRecord {
    pub label: String,
    pub address: String,
    pub is_monitoring: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryImportRecord {
    pub host_id: Option<String>,
    pub host_label: Option<String>,
    pub host_address: String,
    pub status: PingStatus,
    pub latency_ms: Option<f64>,
    pub ttl: Option<i64>,
    pub response_ip: Option<String>,
    pub hostname: Option<String>,
    pub packet_loss: Option<f64>,
    pub error_message: Option<String>,
    pub timestamp: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostsJsonExport {
    pub exported_at: String,
    pub hosts: Vec<Host>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryJsonExport {
    pub exported_at: String,
    pub history: Vec<PingLogEntry>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum HostsJsonImport {
    Plain(Vec<HostImportRecord>),
    Wrapped { hosts: Vec<HostImportRecord> },
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum HistoryJsonImport {
    Plain(Vec<HistoryImportRecord>),
    Wrapped { history: Vec<HistoryImportRecord> },
}
