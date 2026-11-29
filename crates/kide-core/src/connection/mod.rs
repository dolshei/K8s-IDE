//! Per-cluster kube Client pool with health checks and status broadcasts.
//!
//! Each cluster has at most one live `Client`. Connecting a cluster that is
//! already managed first cancels the previous health-check task. Status
//! changes are broadcast so the Tauri IPC layer can relay them to the
//! frontend as events.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};

use kube::config::{KubeConfigOptions, Kubeconfig};
use kube::{Client, Config};
use thiserror::Error;
use tokio::sync::{broadcast, Mutex};
use tokio_util::sync::CancellationToken;
use tracing::{debug, info, warn};

use crate::kubeconfig::ClusterId;

const HEALTH_INTERVAL: Duration = Duration::from_secs(30);
const BROADCAST_CAPACITY: usize = 128;

/// Connection lifecycle status for a single cluster.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConnectionStatus {
    Disconnected,
    Connecting,
    Connected { version: String },
    Error { code: String, message: String },
}

/// A single status change notification.
#[derive(Debug, Clone)]
pub struct StatusEvent {
    pub cluster_id: ClusterId,
    pub status: ConnectionStatus,
}

#[derive(Debug, Error)]
pub enum ConnectionError {
    #[error("kubeconfig error: {0}")]
    Kubeconfig(#[from] kube::config::KubeconfigError),
    #[error("kube client error: {0}")]
    Kube(#[from] kube::Error),
    #[error("cluster not found: {0}")]
    NotFound(String),
}

struct ManagedEntry {
    client: Arc<Client>,
    cancel: CancellationToken,
    status: ConnectionStatus,
}

struct Inner {
    entries: HashMap<String, ManagedEntry>,
}

/// Manages a pool of live kube `Client`s, one per cluster.
///
/// Cheap to clone: all clones share the same backing state.
#[derive(Clone)]
pub struct ConnectionManager {
    inner: Arc<Mutex<Inner>>,
    tx: broadcast::Sender<StatusEvent>,
}

impl ConnectionManager {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(BROADCAST_CAPACITY);
        Self {
            inner: Arc::new(Mutex::new(Inner {
                entries: HashMap::new(),
            })),
            tx,
        }
    }

    /// Subscribe to status change events.
    pub fn subscribe(&self) -> broadcast::Receiver<StatusEvent> {
        self.tx.subscribe()
    }

    /// Return the current status of a cluster without blocking.
    pub async fn status(&self, cluster_id: &ClusterId) -> ConnectionStatus {
        let inner = self.inner.lock().await;
        inner
            .entries
            .get(&cluster_id.0)
            .map(|e| e.status.clone())
            .unwrap_or(ConnectionStatus::Disconnected)
    }

    /// Return the live `Client` for a cluster if it is `Connected`.
    pub async fn get_client(&self, cluster_id: &ClusterId) -> Option<Arc<Client>> {
        let inner = self.inner.lock().await;
        inner
            .entries
            .get(&cluster_id.0)
            .filter(|e| matches!(e.status, ConnectionStatus::Connected { .. }))
            .map(|e| Arc::clone(&e.client))
    }

    /// Start connecting a cluster context from a kubeconfig file.
    ///
    /// If the cluster was already managed it is first disconnected.
    pub async fn connect(
        &self,
        cluster_id: ClusterId,
        kubeconfig_path: PathBuf,
        context_name: String,
    ) -> Result<(), ConnectionError> {
        self.cancel_entry(&cluster_id).await;

        let _ = self.tx.send(StatusEvent {
            cluster_id: cluster_id.clone(),
            status: ConnectionStatus::Connecting,
        });

        let client = Arc::new(build_client(&kubeconfig_path, &context_name).await?);

        let cancel = CancellationToken::new();
        {
            let mut guard = self.inner.lock().await;
            guard.entries.insert(
                cluster_id.0.clone(),
                ManagedEntry {
                    client: Arc::clone(&client),
                    cancel: cancel.clone(),
                    status: ConnectionStatus::Connecting,
                },
            );
        }

        let inner_ref = Arc::clone(&self.inner);
        let tx = self.tx.clone();
        let cid = cluster_id.clone();
        tokio::spawn(health_check_loop(cid, client, inner_ref, tx, cancel));

        Ok(())
    }

    /// Disconnect a cluster and emit `Disconnected`.
    pub async fn disconnect(&self, cluster_id: &ClusterId) -> Result<(), ConnectionError> {
        self.cancel_entry(cluster_id).await;
        let _ = self.tx.send(StatusEvent {
            cluster_id: cluster_id.clone(),
            status: ConnectionStatus::Disconnected,
        });
        Ok(())
    }

    async fn cancel_entry(&self, cluster_id: &ClusterId) {
        let mut guard = self.inner.lock().await;
        if let Some(entry) = guard.entries.remove(&cluster_id.0) {
            entry.cancel.cancel();
        }
    }
}

impl Default for ConnectionManager {
    fn default() -> Self {
        Self::new()
    }
}

/// Build a kube `Client` for one context of a kubeconfig file.
///
/// The file is re-read on every call so edits (e.g. a renewed token) take
/// effect on the next connect.
pub async fn build_client(kubeconfig_path: &Path, context_name: &str) -> Result<Client, ConnectionError> {
    let kubeconfig = Kubeconfig::read_from(kubeconfig_path)?;
    let opts = KubeConfigOptions {
        context: Some(context_name.to_owned()),
        ..Default::default()
    };
    let config = Config::from_custom_kubeconfig(kubeconfig, &opts).await?;
    Ok(Client::try_from(config)?)
}

async fn health_check_loop(
    cluster_id: ClusterId,
    client: Arc<Client>,
    inner: Arc<Mutex<Inner>>,
    tx: broadcast::Sender<StatusEvent>,
    cancel: CancellationToken,
) {
    // Initial health check immediately after connect.
    let initial = probe_version(&client).await;
    let status = match initial {
        Ok(version) => {
            info!(cluster = %cluster_id, %version, "cluster connected");
            ConnectionStatus::Connected { version }
        }
        Err(e) => {
            warn!(cluster = %cluster_id, error = %e, "initial health check failed");
            ConnectionStatus::Error {
                code: "connection_failed".to_string(),
                message: e.to_string(),
            }
        }
    };
    update_and_emit(&cluster_id, &inner, &tx, status).await;

    loop {
        tokio::select! {
            () = cancel.cancelled() => {
                debug!(cluster = %cluster_id, "health check task cancelled");
                break;
            }
            () = tokio::time::sleep(HEALTH_INTERVAL) => {
                let status = match probe_version(&client).await {
                    Ok(version) => ConnectionStatus::Connected { version },
                    Err(e) => {
                        warn!(cluster = %cluster_id, error = %e, "health check failed");
                        ConnectionStatus::Error {
                            code: "health_check_failed".to_string(),
                            message: e.to_string(),
                        }
                    }
                };
                update_and_emit(&cluster_id, &inner, &tx, status).await;
            }
        }
    }
}

async fn update_and_emit(
    cluster_id: &ClusterId,
    inner: &Arc<Mutex<Inner>>,
    tx: &broadcast::Sender<StatusEvent>,
    status: ConnectionStatus,
) {
    {
        let mut guard = inner.lock().await;
        if let Some(entry) = guard.entries.get_mut(&cluster_id.0) {
            entry.status = status.clone();
        }
    }
    let _ = tx.send(StatusEvent {
        cluster_id: cluster_id.clone(),
        status,
    });
}

/// Query `/version` and return the git version string.
async fn probe_version(client: &Client) -> Result<String, kube::Error> {
    let info = client.apiserver_version().await?;
    Ok(info.git_version)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn connection_manager_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<ConnectionManager>();
    }

    #[test]
    fn connection_status_clone_eq() {
        let s1 = ConnectionStatus::Connected {
            version: "v1.28.0".to_string(),
        };
        let s2 = s1.clone();
        assert_eq!(s1, s2);
    }

    fn kubeconfig_with_proxy(dir: &Path, proxy: &str) -> PathBuf {
        let path = dir.join("config");
        let yaml = format!(
            "apiVersion: v1\nkind: Config\nclusters:\n- name: c\n  cluster:\n    server: https://10.0.0.1:6443\n    proxy-url: {proxy}\nusers:\n- name: u\n  user:\n    token: t\ncontexts:\n- name: ctx\n  context:\n    cluster: c\n    user: u\ncurrent-context: ctx\n"
        );
        std::fs::write(&path, yaml).unwrap();
        path
    }

    #[tokio::test]
    async fn build_client_accepts_http_proxy_url() {
        let dir = tempfile::tempdir().unwrap();
        let path = kubeconfig_with_proxy(dir.path(), "http://proxy.corp.local:3128");
        assert!(build_client(&path, "ctx").await.is_ok());
    }

    #[tokio::test]
    async fn build_client_accepts_socks5_proxy_url() {
        let dir = tempfile::tempdir().unwrap();
        let path = kubeconfig_with_proxy(dir.path(), "socks5://proxy.corp.local:1080");
        assert!(build_client(&path, "ctx").await.is_ok());
    }

    #[tokio::test]
    async fn build_client_reports_missing_file() {
        let dir = tempfile::tempdir().unwrap();
        let err = build_client(&dir.path().join("nope"), "ctx").await.err();
        assert!(matches!(err, Some(ConnectionError::Kubeconfig(_))));
    }

    #[tokio::test]
    async fn disconnect_nonexistent_is_ok() {
        let mgr = ConnectionManager::new();
        let id = ClusterId("nonexistent".to_string());
        assert!(mgr.disconnect(&id).await.is_ok());
    }

    #[tokio::test]
    async fn status_of_unknown_cluster_is_disconnected() {
        let mgr = ConnectionManager::new();
        let id = ClusterId("unknown".to_string());
        assert_eq!(mgr.status(&id).await, ConnectionStatus::Disconnected);
    }

    #[tokio::test]
    async fn subscribe_receives_disconnect_event() {
        let mgr = ConnectionManager::new();
        let mut rx = mgr.subscribe();
        let id = ClusterId("test-disconnect".to_string());

        mgr.disconnect(&id).await.unwrap();

        let event = rx.try_recv().expect("should have received an event");
        assert_eq!(event.cluster_id, id);
        assert_eq!(event.status, ConnectionStatus::Disconnected);
    }
}
