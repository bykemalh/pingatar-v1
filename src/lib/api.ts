import { invoke } from "@tauri-apps/api/core";
import type {
  AddHostPayload,
  DashboardStats,
  Host,
  HostDetail,
  ImportExportResult,
  LogSessionInfo,
  MonitorSettings,
  NoteItem,
  PingLogEntry,
  SessionLogLine,
  SubnetConfig,
  UpdateHostPayload,
} from "@/lib/types";

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}

export async function listHosts(): Promise<Host[]> {
  return call<Host[]>("list_hosts");
}

export async function addHost(payload: AddHostPayload): Promise<Host> {
  return call<Host>("add_host", { payload });
}

export async function updateHost(payload: UpdateHostPayload): Promise<Host> {
  return call<Host>("update_host", { payload });
}

export async function removeHost(hostId: string): Promise<void> {
  return call<void>("remove_host", { hostId });
}

export async function startHost(hostId: string): Promise<Host> {
  return call<Host>("start_host", { hostId });
}

export async function stopHost(hostId: string): Promise<Host> {
  return call<Host>("stop_host", { hostId });
}

export async function startAll(): Promise<Host[]> {
  return call<Host[]>("start_all");
}

export async function stopAll(): Promise<Host[]> {
  return call<Host[]>("stop_all");
}

export async function getDashboardStats(): Promise<DashboardStats> {
  return call<DashboardStats>("get_dashboard_stats");
}

export async function getMonitorSettings(): Promise<MonitorSettings> {
  return call<MonitorSettings>("get_monitor_settings");
}

export async function updateMonitorSettings(settings: MonitorSettings): Promise<MonitorSettings> {
  return call<MonitorSettings>("update_monitor_settings", { payload: settings });
}

export async function getSubnetConfigs(): Promise<SubnetConfig[]> {
  return call<SubnetConfig[]>("get_subnet_configs");
}

export async function saveSubnetConfigs(configs: SubnetConfig[]): Promise<SubnetConfig[]> {
  return call<SubnetConfig[]>("save_subnet_configs", { payload: { configs } });
}

export async function getNotes(): Promise<NoteItem[]> {
  return call<NoteItem[]>("get_notes");
}

export async function saveNotes(notes: NoteItem[]): Promise<NoteItem[]> {
  return call<NoteItem[]>("save_notes", { payload: { notes } });
}

export async function getHostDetail(hostId: string): Promise<HostDetail> {
  return call<HostDetail>("get_host_detail", { hostId });
}

export async function getRecentLogs(limit = 300): Promise<PingLogEntry[]> {
  return call<PingLogEntry[]>("get_recent_logs", { limit });
}

export async function getLiveLogLines(limit = 100): Promise<SessionLogLine[]> {
  return call<SessionLogLine[]>("get_live_log_lines", { limit });
}

export async function getActiveLogSession(): Promise<LogSessionInfo> {
  return call<LogSessionInfo>("get_active_log_session");
}

export async function exportHostsJson(path: string): Promise<void> {
  return call<void>("export_hosts_json", { path });
}

export async function exportHostsCsv(path: string): Promise<void> {
  return call<void>("export_hosts_csv", { path });
}

export async function exportHistoryJson(path: string): Promise<void> {
  return call<void>("export_history_json", { path });
}

export async function exportHistoryCsv(path: string): Promise<void> {
  return call<void>("export_history_csv", { path });
}

export async function importHostsJson(path: string): Promise<ImportExportResult> {
  return call<ImportExportResult>("import_hosts_json", { path });
}

export async function importHostsCsv(path: string): Promise<ImportExportResult> {
  return call<ImportExportResult>("import_hosts_csv", { path });
}

export async function importHistoryJson(path: string): Promise<ImportExportResult> {
  return call<ImportExportResult>("import_history_json", { path });
}

export async function importHistoryCsv(path: string): Promise<ImportExportResult> {
  return call<ImportExportResult>("import_history_csv", { path });
}

export async function exportPdfReport(path: string): Promise<void> {
  return call<void>("export_pdf_report", { path });
}
