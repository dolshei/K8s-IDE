use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{Manager, State};

use crate::state::AppState;

// ── Types ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CrashReport {
    pub started_at: String,
    pub version: String,
    pub os: String,
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Returns the crash report from the previous session, or `None` if the
/// previous session exited cleanly.
#[tauri::command]
#[specta::specta]
pub fn crash_report_check(app: tauri::AppHandle) -> Option<CrashReport> {
    let data_dir = app.path().app_data_dir().ok()?;
    let marker = kide_core::crash_report::read_marker(&data_dir)?;
    Some(CrashReport {
        started_at: marker.started_at,
        version: marker.version,
        os: marker.os,
    })
}

/// Clears the crash report so it is not shown again on the next launch.
#[tauri::command]
#[specta::specta]
pub fn crash_report_clear(app: tauri::AppHandle) -> Result<(), String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;
    kide_core::crash_report::clear_marker(&data_dir).map_err(|e| e.to_string())
}
