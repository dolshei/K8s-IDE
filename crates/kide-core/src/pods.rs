use crate::cluster::ClusterClient;
use k8s_openapi::api::core::v1::Pod;
use kube::{api::ListParams, Api};
use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Clone, Serialize)]
pub struct PodSummary {
    pub name: String,
    pub namespace: String,
    pub phase: String,
    pub ready: u32,
    pub total: u32,
    pub restarts: u32,
}

#[derive(Debug, Error)]
pub enum PodError {
    #[error("Kubernetes API error: {0}")]
    Kube(#[from] kube::Error),
}

/// Returns a summary list of pods in the given namespace (or all namespaces if `None`).
pub async fn list_pods(client: &ClusterClient, namespace: Option<&str>) -> Result<Vec<PodSummary>, PodError> {
    let api: Api<Pod> = match namespace {
        Some(ns) => Api::namespaced(client.inner().clone(), ns),
        None => Api::all(client.inner().clone()),
    };
    let pod_list = api.list(&ListParams::default()).await?;
    Ok(pod_list.items.into_iter().filter_map(summarize).collect())
}

fn summarize(pod: Pod) -> Option<PodSummary> {
    let name = pod.metadata.name?;
    let namespace = pod.metadata.namespace.unwrap_or_default();
    let status = pod.status.as_ref();
    let phase = status.and_then(|s| s.phase.as_deref()).unwrap_or("Unknown").to_string();
    let container_statuses = status.and_then(|s| s.container_statuses.as_deref()).unwrap_or(&[]);
    let ready = container_statuses.iter().filter(|cs| cs.ready).count() as u32;
    let total = container_statuses.len() as u32;
    let restarts = container_statuses.iter().map(|cs| cs.restart_count).sum::<i32>() as u32;
    Some(PodSummary {
        name,
        namespace,
        phase,
        ready,
        total,
        restarts,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cluster::ClusterClient;

    #[tokio::test]
    #[ignore = "requires a running kind cluster — run with --include-ignored"]
    async fn list_pods_from_kind_cluster() {
        let client = ClusterClient::try_default()
            .await
            .expect("kubeconfig must be available");
        let pods = list_pods(&client, None).await.expect("list_pods must succeed");
        assert!(!pods.is_empty(), "expected at least one pod from the kind cluster");
        for pod in &pods {
            println!(
                "{}/{} [{}] {}/{}",
                pod.namespace, pod.name, pod.phase, pod.ready, pod.total
            );
        }
    }
}
