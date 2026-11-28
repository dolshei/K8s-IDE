use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;

use crate::state::AppState;

// ── Types ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum HelmReleaseStatus {
    Deployed,
    Failed,
    PendingInstall,
    PendingUpgrade,
    PendingRollback,
    Uninstalling,
    Superseded,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HelmRelease {
    pub name: String,
    pub namespace: String,
    pub chart: String,
    pub chart_version: String,
    pub app_version: String,
    pub status: HelmReleaseStatus,
    pub revision: u32,
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HelmInstallParams {
    pub cluster_id: String,
    pub namespace: String,
    pub release_name: String,
    pub chart: String,
    pub values_yaml: Option<String>,
    pub create_namespace: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HelmUpgradeParams {
    pub cluster_id: String,
    pub namespace: String,
    pub release_name: String,
    pub chart: String,
    pub values_yaml: Option<String>,
    pub install: bool,
}

// ── Errors ────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Type)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum HelmError {
    NotConnected { cluster_id: String },
    HelmNotFound,
    ReleaseNotFound { name: String },
    Internal { message: String },
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// List Helm releases in a cluster, optionally filtered by namespace.
#[tauri::command]
#[specta::specta]
pub async fn helm_list(
    _state: State<'_, AppState>,
    cluster_id: String,
    namespace: Option<String>,
) -> Result<Vec<HelmRelease>, HelmError> {
    let _ = (cluster_id, namespace);
    Err(HelmError::Internal {
        message: "not implemented — M5-04 will replace this stub".into(),
    })
}

/// Install a Helm chart.
#[tauri::command]
#[specta::specta]
pub async fn helm_install(_state: State<'_, AppState>, params: HelmInstallParams) -> Result<HelmRelease, HelmError> {
    let _ = params;
    Err(HelmError::Internal {
        message: "not implemented — M5-04 will replace this stub".into(),
    })
}

/// Uninstall a Helm release.
#[tauri::command]
#[specta::specta]
pub async fn helm_uninstall(
    _state: State<'_, AppState>,
    cluster_id: String,
    namespace: String,
    release_name: String,
) -> Result<(), HelmError> {
    let _ = (cluster_id, namespace, release_name);
    Err(HelmError::Internal {
        message: "not implemented — M5-04 will replace this stub".into(),
    })
}

/// Upgrade (or install) a Helm release.
#[tauri::command]
#[specta::specta]
pub async fn helm_upgrade(_state: State<'_, AppState>, params: HelmUpgradeParams) -> Result<HelmRelease, HelmError> {
    let _ = params;
    Err(HelmError::Internal {
        message: "not implemented — M5-04 will replace this stub".into(),
    })
}
