use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

// ── Types ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub version: String,
    pub current_version: String,
    pub body: Option<String>,
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Check for a pending update. Returns the update metadata if one is available,
/// or `None` if the app is already up to date or the check fails silently.
#[tauri::command]
#[specta::specta]
pub async fn update_check(app: AppHandle) -> Option<UpdateInfo> {
    let current = app.package_info().version.to_string();
    let update = app.updater_builder().build().ok()?.check().await.ok()??;
    Some(UpdateInfo {
        version: update.version.clone(),
        current_version: current,
        body: update.body.clone(),
    })
}

/// Download and install the pending update, then restart the app.
/// Returns an error string if the installation fails.
#[tauri::command]
#[specta::specta]
pub async fn update_install(app: AppHandle) -> Result<(), String> {
    let update = app
        .updater_builder()
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "업데이트가 없습니다.".to_owned())?;

    let mut downloaded = 0u64;
    update
        .download_and_install(
            |chunk, total| {
                downloaded += chunk as u64;
                let _ = total; // progress reporting not wired to UI here
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;

    app.restart();
}
