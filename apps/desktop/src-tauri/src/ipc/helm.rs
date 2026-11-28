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

// ── Helpers ───────────────────────────────────────────────────────────────────

fn map_helm_error(e: kide_core::helm::HelmError) -> HelmError {
    match e {
        kide_core::helm::HelmError::NotFound => HelmError::HelmNotFound,
        kide_core::helm::HelmError::CommandFailed(msg) => HelmError::Internal { message: msg },
        kide_core::helm::HelmError::Parse(msg) => HelmError::Internal { message: msg },
        kide_core::helm::HelmError::Io(e) => HelmError::Internal { message: e.to_string() },
    }
}

fn map_status(status: &str) -> HelmReleaseStatus {
    match status {
        "deployed" => HelmReleaseStatus::Deployed,
        "failed" => HelmReleaseStatus::Failed,
        "pending-install" => HelmReleaseStatus::PendingInstall,
        "pending-upgrade" => HelmReleaseStatus::PendingUpgrade,
        "pending-rollback" => HelmReleaseStatus::PendingRollback,
        "uninstalling" => HelmReleaseStatus::Uninstalling,
        "superseded" => HelmReleaseStatus::Superseded,
        _ => HelmReleaseStatus::Unknown,
    }
}

fn to_release(info: kide_core::helm::ReleaseInfo) -> HelmRelease {
    let status = map_status(&info.status);
    HelmRelease {
        name: info.name,
        namespace: info.namespace,
        chart: info.chart,
        chart_version: info.chart_version,
        app_version: info.app_version,
        status,
        revision: info.revision,
        updated: info.updated,
    }
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// List Helm releases in a cluster, optionally filtered by namespace.
#[tauri::command]
#[specta::specta]
pub async fn helm_list(
    state: State<'_, AppState>,
    cluster_id: String,
    namespace: Option<String>,
) -> Result<Vec<HelmRelease>, HelmError> {
    let record = state
        .repo
        .get(&cluster_id)
        .await
        .map_err(|e| HelmError::Internal { message: e.to_string() })?
        .ok_or_else(|| HelmError::NotConnected {
            cluster_id: cluster_id.clone(),
        })?;

    let releases = kide_core::helm::list_releases(
        std::path::Path::new(&record.kubeconfig_path),
        &record.context_name,
        namespace.as_deref(),
    )
    .await
    .map_err(map_helm_error)?;

    Ok(releases.into_iter().map(to_release).collect())
}

/// Install a Helm chart.
#[tauri::command]
#[specta::specta]
pub async fn helm_install(state: State<'_, AppState>, params: HelmInstallParams) -> Result<HelmRelease, HelmError> {
    let record = state
        .repo
        .get(&params.cluster_id)
        .await
        .map_err(|e| HelmError::Internal { message: e.to_string() })?
        .ok_or_else(|| HelmError::NotConnected {
            cluster_id: params.cluster_id.clone(),
        })?;

    let info = kide_core::helm::install_release(
        std::path::Path::new(&record.kubeconfig_path),
        &record.context_name,
        &kide_core::helm::InstallParams {
            namespace: &params.namespace,
            release_name: &params.release_name,
            chart: &params.chart,
            values_yaml: params.values_yaml.as_deref(),
            create_namespace: params.create_namespace,
        },
    )
    .await
    .map_err(map_helm_error)?;

    Ok(to_release(info))
}

/// Uninstall a Helm release.
#[tauri::command]
#[specta::specta]
pub async fn helm_uninstall(
    state: State<'_, AppState>,
    cluster_id: String,
    namespace: String,
    release_name: String,
) -> Result<(), HelmError> {
    let record = state
        .repo
        .get(&cluster_id)
        .await
        .map_err(|e| HelmError::Internal { message: e.to_string() })?
        .ok_or_else(|| HelmError::NotConnected {
            cluster_id: cluster_id.clone(),
        })?;

    kide_core::helm::uninstall_release(
        std::path::Path::new(&record.kubeconfig_path),
        &record.context_name,
        &namespace,
        &release_name,
    )
    .await
    .map_err(map_helm_error)?;

    Ok(())
}

/// Upgrade (or install) a Helm release.
#[tauri::command]
#[specta::specta]
pub async fn helm_upgrade(state: State<'_, AppState>, params: HelmUpgradeParams) -> Result<HelmRelease, HelmError> {
    let record = state
        .repo
        .get(&params.cluster_id)
        .await
        .map_err(|e| HelmError::Internal { message: e.to_string() })?
        .ok_or_else(|| HelmError::NotConnected {
            cluster_id: params.cluster_id.clone(),
        })?;

    let info = kide_core::helm::upgrade_release(
        std::path::Path::new(&record.kubeconfig_path),
        &record.context_name,
        &kide_core::helm::UpgradeParams {
            namespace: &params.namespace,
            release_name: &params.release_name,
            chart: &params.chart,
            values_yaml: params.values_yaml.as_deref(),
            install: params.install,
        },
    )
    .await
    .map_err(map_helm_error)?;

    Ok(to_release(info))
}
