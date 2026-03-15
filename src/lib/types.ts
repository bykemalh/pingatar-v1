export type PingStatus = "unknown" | "online" | "timeout" | "error";

export type HostFilter = "all" | "online" | "offline" | "high-latency";

export interface Host {
  id: string;
  label: string;
  address: string;
  isMonitoring: boolean;
  lastStatus: PingStatus;
  lastLatencyMs: number | null;
  lastTtl: number | null;
  lastResponseIp: string | null;
  lastHostname: string | null;
  packetLoss: number;
  totalPings: number;
  totalSuccess: number;
  totalUptimeSecs: number;
  totalDowntimeSecs: number;
  downSince: number | null;
  lastPingAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface DashboardStats {
  totalHosts: number;
  onlineCount: number;
  averageLatencyMs: number;
  activeAlarms: number;
  offlineCount: number;
  highLatencyCount: number;
}

export interface PingLogEntry {
  id: string;
  hostId: string;
  hostLabel: string;
  hostAddress: string;
  status: PingStatus;
  latencyMs: number | null;
  ttl: number | null;
  responseIp: string | null;
  hostname: string | null;
  packetLoss: number;
  errorMessage: string | null;
  timestamp: number;
}

export interface LatencyPoint {
  timestamp: number;
  latencyMs: number;
}

export interface HostDetail {
  host: Host;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  avgLatencyMs: number | null;
  continuousDowntimeSecs: number;
  uptimePercentage: number;
  latencyHistory: LatencyPoint[];
  recentLogs: PingLogEntry[];
}

export interface AddHostPayload {
  label: string;
  address: string;
}

export interface UpdateHostPayload {
  hostId: string;
  label: string;
  address: string;
}

export interface MonitorSettings {
  pingIntervalSecs: number;
  payloadSizeBytes: number;
}

export interface SubnetConfig {
  id: string;
  departmentName: string;
  subnetPrefix: string;
  description: string | null;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface NotificationItem {
  id: string;
  hostId: string;
  hostLabel: string;
  hostAddress: string;
  message: string;
  createdAt: number;
  read: boolean;
}

export interface ImportExportResult {
  imported: number;
  skipped: number;
  message: string;
}

export interface HostUpdateEvent {
  host: Host;
  log: PingLogEntry;
}

export interface LogSessionInfo {
  sessionId: string;
  fileName: string;
  filePath: string;
  startedAt: number;
}

export interface SessionLogLine {
  sessionId: string;
  timestamp: number;
  hostLabel: string;
  hostAddress: string;
  status: PingStatus;
  latencyMs: number | null;
  ttl: number | null;
  packetLoss: number;
  errorMessage: string | null;
  message: string;
}
