use serde::{Deserialize, Serialize};
use specta::Type;

/// Stable identifier for a cluster context.
/// Computed as hex(SHA-256(kubeconfig_path + "\0" + context_name)) — implemented in M1-02.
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

fn mock_cluster() -> ClusterInfo {
    ClusterInfo {
        id: ClusterId("mock-00000000".to_string()),
        name: "local-kind".to_string(),
        server: "https://127.0.0.1:6443".to_string(),
        auth_kind: AuthKind::Certificate,
        color: Some("#4a90e2".to_string()),
        favorite: true,
        kubeconfig_path: "~/.kube/config".to_string(),
        context_name: "kind-kind".to_string(),
    }
}

#[tauri::command]
#[specta::specta]
pub async fn list_clusters() -> Result<Vec<ClusterInfo>, String> {
    Ok(vec![mock_cluster()])
}

#[tauri::command]
#[specta::specta]
pub async fn import_kubeconfig(path: Option<String>, text: Option<String>) -> Result<Vec<ClusterId>, String> {
    let _ = (path, text);
    Ok(vec![ClusterId("mock-00000000".to_string())])
}

#[tauri::command]
#[specta::specta]
pub async fn remove_cluster(id: ClusterId) -> Result<(), String> {
    let _ = id;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn connect(id: ClusterId) -> Result<(), String> {
    let _ = id;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn disconnect(id: ClusterId) -> Result<(), String> {
    let _ = id;
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn update_cluster_meta(
    id: ClusterId,
    color: Option<String>,
    favorite: Option<bool>,
) -> Result<ClusterInfo, String> {
    Ok(ClusterInfo {
        id,
        name: "local-kind".to_string(),
        server: "https://127.0.0.1:6443".to_string(),
        auth_kind: AuthKind::Certificate,
        color,
        favorite: favorite.unwrap_or(false),
        kubeconfig_path: "~/.kube/config".to_string(),
        context_name: "kind-kind".to_string(),
    })
}
