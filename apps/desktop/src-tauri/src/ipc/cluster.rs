use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;

use crate::state::AppState;

/// Stable identifier for a cluster context.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct ClusterId(pub String);

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "type")]
pub enum AuthKind {
    Certificate,
    Token,
    Exec { plugin: String },
    Oidc,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ClusterInfo {
    pub id: ClusterId,
    pub name: String,
    pub server: String,
    pub auth_kind: AuthKind,
    pub color: Option<String>,
    pub favorite: bool,
    pub kubeconfig_path: String,
    pub context_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "type")]
pub enum ConnectionStatus {
    Disconnected,
    Connecting,
    Connected { version: String },
    Error { code: String, message: String },
}

/// Emitted whenever a cluster's connection status changes.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ClusterStatusChanged {
    pub id: ClusterId,
    pub status: ConnectionStatus,
}

impl tauri_specta::Event for ClusterStatusChanged {
    const NAME: &'static str = "cluster-status-changed";
}

// ── Type conversion helpers ──────────────────────────────────────────────────

fn store_auth_to_ipc(a: kide_store::cluster_repo::AuthKind) -> AuthKind {
    use kide_store::cluster_repo::AuthKind as S;
    match a {
        S::Certificate => AuthKind::Certificate,
        S::Token => AuthKind::Token,
        S::Exec { plugin } => AuthKind::Exec { plugin },
        S::Oidc => AuthKind::Oidc,
        S::Unknown => AuthKind::Unknown,
    }
}

fn core_auth_to_store(a: kide_core::auth::AuthKind) -> kide_store::cluster_repo::AuthKind {
    use kide_core::auth::AuthKind as C;
    use kide_store::cluster_repo::AuthKind as S;
    match a {
        C::Certificate => S::Certificate,
        C::Token => S::Token,
        C::Exec { plugin } => S::Exec { plugin },
        C::Oidc => S::Oidc,
        C::Unknown => S::Unknown,
    }
}

fn record_to_info(r: kide_store::cluster_repo::ClusterRecord) -> ClusterInfo {
    ClusterInfo {
        id: ClusterId(r.id),
        name: r.name,
        server: r.server,
        auth_kind: store_auth_to_ipc(r.auth_kind),
        color: r.color,
        favorite: r.favorite,
        kubeconfig_path: r.kubeconfig_path,
        context_name: r.context_name,
    }
}

// ── Commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
#[specta::specta]
pub async fn list_clusters(state: State<'_, AppState>) -> Result<Vec<ClusterInfo>, String> {
    state
        .repo
        .list()
        .await
        .map(|records| records.into_iter().map(record_to_info).collect())
        .map_err(|e| e.to_string())
}

/// Directory where kubeconfig text pasted into the app is stored.
fn inline_kubeconfig_dir() -> std::path::PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| std::path::PathBuf::from("."))
        .join("kide")
        .join("kubeconfigs")
}

/// Persist imported entries, keeping the user's colour/favourite for
/// clusters that were already known.
pub(crate) async fn save_entries(
    repo: &kide_store::cluster_repo::ClusterRepository,
    entries: Vec<kide_core::kubeconfig::ImportEntry>,
) -> Result<Vec<ClusterId>, String> {
    let mut imported = Vec::new();
    for entry in entries {
        let existing = repo.get(&entry.cluster_id.0).await.map_err(|e| e.to_string())?;
        let (color, favorite) = existing.map(|r| (r.color, r.favorite)).unwrap_or((None, false));
        let record = kide_store::cluster_repo::ClusterRecord {
            id: entry.cluster_id.0.clone(),
            name: entry.context_name.clone(),
            server: entry.server_url,
            auth_kind: core_auth_to_store(entry.auth_kind),
            color,
            favorite,
            kubeconfig_path: entry.source_path.to_string_lossy().into_owned(),
            context_name: entry.context_name,
        };
        repo.upsert(&record).await.map_err(|e| e.to_string())?;
        imported.push(ClusterId(entry.cluster_id.0));
    }
    Ok(imported)
}

/// Import every kubeconfig found via `KUBECONFIG` or `~/.kube/config`.
///
/// Called once at start-up. Failures are logged and skipped so a broken
/// kubeconfig never prevents the app from starting.
pub(crate) async fn auto_import_discovered(repo: &kide_store::cluster_repo::ClusterRepository) {
    for path in kide_core::kubeconfig::discover_existing() {
        match kide_core::kubeconfig::import_from_path(&path) {
            Ok(entries) => match save_entries(repo, entries).await {
                Ok(ids) => tracing::info!(path = %path.display(), count = ids.len(), "auto-imported kubeconfig"),
                Err(e) => tracing::warn!(path = %path.display(), error = %e, "failed to save auto-imported kubeconfig"),
            },
            Err(e) => tracing::warn!(path = %path.display(), error = %e, "failed to auto-import kubeconfig"),
        }
    }
}

#[tauri::command]
#[specta::specta]
pub async fn import_kubeconfig(
    path: Option<String>,
    text: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<ClusterId>, String> {
    let entries = if let Some(p) = path {
        let pb = kide_core::kubeconfig::normalize_input_path(&p);
        kide_core::kubeconfig::import_from_path(&pb).map_err(|e| e.to_string())?
    } else if let Some(yaml) = text {
        // Validate first so an invalid paste never leaves a file behind.
        let placeholder = inline_kubeconfig_dir().join("inline.yaml");
        kide_core::kubeconfig::import_from_yaml(&yaml, &placeholder).map_err(|e| e.to_string())?;
        // Connecting re-reads the kubeconfig from disk, so store the pasted
        // text as a file and import from there.
        let stored = kide_core::kubeconfig::store_inline_kubeconfig(&yaml, &inline_kubeconfig_dir())
            .map_err(|e| e.to_string())?;
        kide_core::kubeconfig::import_from_path(&stored).map_err(|e| e.to_string())?
    } else {
        return Err("either 'path' or 'text' must be provided".to_string());
    };

    save_entries(&state.repo, entries).await
}

#[tauri::command]
#[specta::specta]
pub async fn remove_cluster(id: ClusterId, state: State<'_, AppState>) -> Result<(), String> {
    let core_id = kide_core::kubeconfig::ClusterId(id.0.clone());
    // Best-effort disconnect; ignore error if not connected.
    let _ = state.connection.disconnect(&core_id).await;
    state.repo.delete(&id.0).await.map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn connect(id: ClusterId, state: State<'_, AppState>) -> Result<(), String> {
    let record = state
        .repo
        .get(&id.0)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("cluster '{}' not found", id.0))?;

    let core_id = kide_core::kubeconfig::ClusterId(id.0.clone());
    let path = std::path::PathBuf::from(&record.kubeconfig_path);

    state
        .connection
        .connect(core_id, path, record.context_name)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn disconnect(id: ClusterId, state: State<'_, AppState>) -> Result<(), String> {
    let core_id = kide_core::kubeconfig::ClusterId(id.0.clone());
    state.connection.disconnect(&core_id).await.map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn update_cluster_meta(
    id: ClusterId,
    color: Option<String>,
    favorite: Option<bool>,
    state: State<'_, AppState>,
) -> Result<ClusterInfo, String> {
    let fav = favorite.unwrap_or(false);
    state
        .repo
        .update_preferences(&id.0, color.as_deref(), fav)
        .await
        .map_err(|e| e.to_string())?;

    state
        .repo
        .get(&id.0)
        .await
        .map_err(|e| e.to_string())?
        .map(record_to_info)
        .ok_or_else(|| format!("cluster '{}' not found after update", id.0))
}
