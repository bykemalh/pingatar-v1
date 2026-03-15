mod db;
mod error;
mod models;
mod monitor;
mod session_logger;

use crate::db::Database;
use crate::error::AppResult;
use crate::models::{
    AddHostPayload, DashboardStats, Host, HostDetail, ImportExportResult, LogSessionInfo,
    MonitorSettings, NoteItem, PingLogEntry, SaveNotesPayload, SaveSubnetConfigsPayload,
    SessionLogLine, SubnetConfig, UpdateHostPayload,
    UpdateMonitorSettingsPayload,
};
use crate::monitor::MonitorService;
use crate::session_logger::SessionLogger;
use std::sync::Arc;
use tauri::Manager;
use tauri::State;

#[derive(Clone)]
struct AppState {
    db: Database,
    monitor: MonitorService,
    logger: SessionLogger,
}

type SharedState = Arc<AppState>;

fn into_command_result<T>(result: AppResult<T>) -> Result<T, String> {
    result.map_err(|error| error.to_string())
}

async fn ensure_session_if_idle(state: &SharedState) -> Result<(), String> {
    if !state.monitor.has_active_tasks().await {
        let _ = into_command_result(state.logger.rotate_session().await)?;
    }

    Ok(())
}

#[tauri::command]
async fn list_hosts(state: State<'_, SharedState>) -> Result<Vec<Host>, String> {
    into_command_result(state.db.list_hosts().await)
}

#[tauri::command]
async fn add_host(payload: AddHostPayload, state: State<'_, SharedState>) -> Result<Host, String> {
    let host = into_command_result(state.db.add_host(payload.label, payload.address).await)?;
    if host.is_monitoring {
        ensure_session_if_idle(state.inner()).await?;
        state.monitor.start_host(host.clone()).await;
    }
    Ok(host)
}

#[tauri::command]
async fn update_host(payload: UpdateHostPayload, state: State<'_, SharedState>) -> Result<Host, String> {
    state.monitor.stop_host(&payload.host_id).await;
    let host = into_command_result(
        state
            .db
            .update_host(payload.host_id.clone(), payload.label, payload.address)
            .await,
    )?;

    if host.is_monitoring {
        ensure_session_if_idle(state.inner()).await?;
        state.monitor.start_host(host.clone()).await;
    }

    Ok(host)
}

#[tauri::command]
async fn remove_host(host_id: String, state: State<'_, SharedState>) -> Result<(), String> {
    state.monitor.stop_host(&host_id).await;
    into_command_result(state.db.delete_host(host_id).await)
}

#[tauri::command]
async fn start_host(host_id: String, state: State<'_, SharedState>) -> Result<Host, String> {
    ensure_session_if_idle(state.inner()).await?;
    let host = into_command_result(state.db.set_host_monitoring(host_id, true).await)?;
    state.monitor.start_host(host.clone()).await;
    Ok(host)
}

#[tauri::command]
async fn stop_host(host_id: String, state: State<'_, SharedState>) -> Result<Host, String> {
    state.monitor.stop_host(&host_id).await;
    into_command_result(state.db.set_host_monitoring(host_id, false).await)
}

#[tauri::command]
async fn start_all(state: State<'_, SharedState>) -> Result<Vec<Host>, String> {
    ensure_session_if_idle(state.inner()).await?;
    let hosts = into_command_result(state.db.set_all_monitoring(true).await)?;
    for host in hosts.iter().filter(|host| host.is_monitoring) {
        state.monitor.start_host(host.clone()).await;
    }
    Ok(hosts)
}

#[tauri::command]
async fn stop_all(state: State<'_, SharedState>) -> Result<Vec<Host>, String> {
    state.monitor.stop_all().await;
    into_command_result(state.db.set_all_monitoring(false).await)
}

#[tauri::command]
async fn get_dashboard_stats(state: State<'_, SharedState>) -> Result<DashboardStats, String> {
    into_command_result(state.db.get_dashboard_stats().await)
}

#[tauri::command]
async fn get_monitor_settings(state: State<'_, SharedState>) -> Result<MonitorSettings, String> {
    into_command_result(state.db.get_monitor_settings().await)
}

#[tauri::command]
async fn update_monitor_settings(
    payload: UpdateMonitorSettingsPayload,
    state: State<'_, SharedState>,
) -> Result<MonitorSettings, String> {
    let settings = into_command_result(
        state
            .db
            .update_monitor_settings(payload.ping_interval_secs, payload.payload_size_bytes)
            .await,
    )?;

    state.monitor.apply_settings(settings).await;
    Ok(settings)
}

#[tauri::command]
async fn get_subnet_configs(state: State<'_, SharedState>) -> Result<Vec<SubnetConfig>, String> {
    into_command_result(state.db.get_subnet_configs().await)
}

#[tauri::command]
async fn save_subnet_configs(
    payload: SaveSubnetConfigsPayload,
    state: State<'_, SharedState>,
) -> Result<Vec<SubnetConfig>, String> {
    into_command_result(state.db.save_subnet_configs(payload.configs).await)
}

#[tauri::command]
async fn get_notes(state: State<'_, SharedState>) -> Result<Vec<NoteItem>, String> {
    into_command_result(state.db.get_notes().await)
}

#[tauri::command]
async fn save_notes(payload: SaveNotesPayload, state: State<'_, SharedState>) -> Result<Vec<NoteItem>, String> {
    into_command_result(state.db.save_notes(payload.notes).await)
}

#[tauri::command]
async fn get_host_detail(host_id: String, state: State<'_, SharedState>) -> Result<HostDetail, String> {
    into_command_result(state.db.get_host_detail(host_id).await)
}

#[tauri::command]
async fn get_recent_logs(limit: Option<i64>, state: State<'_, SharedState>) -> Result<Vec<PingLogEntry>, String> {
    let selected_limit = limit.unwrap_or(300).clamp(1, 5000);
    into_command_result(state.db.get_recent_logs(selected_limit).await)
}

#[tauri::command]
async fn get_live_log_lines(limit: Option<usize>, state: State<'_, SharedState>) -> Result<Vec<SessionLogLine>, String> {
    let selected_limit = limit.unwrap_or(20).clamp(1, 5000);
    into_command_result(state.logger.read_recent_lines(selected_limit).await)
}

#[tauri::command]
async fn get_active_log_session(state: State<'_, SharedState>) -> Result<LogSessionInfo, String> {
    Ok(state.logger.active_session().await)
}

#[tauri::command]
async fn export_hosts_json(path: String, state: State<'_, SharedState>) -> Result<(), String> {
    into_command_result(state.db.export_hosts_json(path).await)
}

#[tauri::command]
async fn export_hosts_csv(path: String, state: State<'_, SharedState>) -> Result<(), String> {
    into_command_result(state.db.export_hosts_csv(path).await)
}

#[tauri::command]
async fn export_history_json(path: String, state: State<'_, SharedState>) -> Result<(), String> {
    into_command_result(state.db.export_history_json(path).await)
}

#[tauri::command]
async fn export_history_csv(path: String, state: State<'_, SharedState>) -> Result<(), String> {
    into_command_result(state.db.export_history_csv(path).await)
}

#[tauri::command]
async fn import_hosts_json(path: String, state: State<'_, SharedState>) -> Result<ImportExportResult, String> {
    let result = into_command_result(state.db.import_hosts_json(path).await)?;
    state.monitor.stop_all().await;
    let _ = into_command_result(state.logger.rotate_session().await)?;
    let _ = state.monitor.start_enabled_hosts().await;
    Ok(result)
}

#[tauri::command]
async fn import_hosts_csv(path: String, state: State<'_, SharedState>) -> Result<ImportExportResult, String> {
    let result = into_command_result(state.db.import_hosts_csv(path).await)?;
    state.monitor.stop_all().await;
    let _ = into_command_result(state.logger.rotate_session().await)?;
    let _ = state.monitor.start_enabled_hosts().await;
    Ok(result)
}

#[tauri::command]
async fn import_history_json(path: String, state: State<'_, SharedState>) -> Result<ImportExportResult, String> {
    let result = into_command_result(state.db.import_history_json(path).await)?;
    let _ = state.monitor.start_enabled_hosts().await;
    Ok(result)
}

#[tauri::command]
async fn import_history_csv(path: String, state: State<'_, SharedState>) -> Result<ImportExportResult, String> {
    let result = into_command_result(state.db.import_history_csv(path).await)?;
    let _ = state.monitor.start_enabled_hosts().await;
    Ok(result)
}

#[tauri::command]
async fn export_pdf_report(path: String, state: State<'_, SharedState>) -> Result<(), String> {
    into_command_result(state.db.generate_pdf_report(path).await)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_data_dir)?;

            let database = Database::new(app_data_dir.join("pingatar.db"))?;
            let logger = SessionLogger::new(app_data_dir.clone())?;
            let monitor = MonitorService::new(
                database.clone(),
                logger.clone(),
                app.handle().clone(),
                MonitorSettings::default(),
            );

            let shared_state = Arc::new(AppState {
                db: database,
                monitor,
                logger,
            });

            app.manage(shared_state.clone());
            tauri::async_runtime::spawn(async move {
                if let Ok(settings) = shared_state.db.get_monitor_settings().await {
                    shared_state.monitor.apply_settings(settings).await;
                }
                let _ = shared_state.monitor.start_enabled_hosts().await;
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_hosts,
            add_host,
            update_host,
            remove_host,
            start_host,
            stop_host,
            start_all,
            stop_all,
            get_dashboard_stats,
            get_monitor_settings,
            update_monitor_settings,
            get_subnet_configs,
            save_subnet_configs,
            get_notes,
            save_notes,
            get_host_detail,
            get_recent_logs,
            get_live_log_lines,
            get_active_log_session,
            export_hosts_json,
            export_hosts_csv,
            export_history_json,
            export_history_csv,
            import_hosts_json,
            import_hosts_csv,
            import_history_json,
            import_history_csv,
            export_pdf_report,
        ]);

    if let Err(error) = builder.run(tauri::generate_context!()) {
        eprintln!("application error: {error}");
    }
}
