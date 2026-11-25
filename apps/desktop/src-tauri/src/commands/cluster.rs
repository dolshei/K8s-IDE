use kide_core::cluster::ClusterClient;
use specta::Type;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, Type)]
pub struct PodInfo {
    pub name: String,
    pub namespace: String,
    pub phase: String,
    pub ready: u32,
    pub total: u32,
    pub restarts: u32,
}

#[tauri::command]
#[specta::specta]
pub async fn list_pods(namespace: Option<String>) -> Result<Vec<PodInfo>, String> {
    let client = ClusterClient::try_default().await.map_err(|e| e.to_string())?;
    let pods = kide_core::pods::list_pods(&client, namespace.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    Ok(pods
        .into_iter()
        .map(|p| PodInfo {
            name: p.name,
            namespace: p.namespace,
            phase: p.phase,
            ready: p.ready,
            total: p.total,
            restarts: p.restarts,
        })
        .collect())
}
