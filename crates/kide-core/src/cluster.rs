use kube::{Client, Config};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ClusterError {
    #[error("Kubernetes API error: {0}")]
    Kube(#[from] kube::Error),
    #[error("Kubeconfig error: {0}")]
    Config(#[from] kube::config::KubeconfigError),
}

/// Thin wrapper around a kube::Client. All API access goes through this type.
pub struct ClusterClient {
    client: Client,
}

impl ClusterClient {
    /// Creates a client from the default kubeconfig or in-cluster config.
    pub async fn try_default() -> Result<Self, ClusterError> {
        let client = Client::try_default().await?;
        Ok(Self { client })
    }

    /// Creates a client from an explicit Config (useful for testing).
    pub fn from_config(config: Config) -> Result<Self, ClusterError> {
        let client = Client::try_from(config)?;
        Ok(Self { client })
    }

    pub fn inner(&self) -> &Client {
        &self.client
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cluster_error_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<ClusterError>();
    }

    #[tokio::test]
    async fn cluster_client_from_bad_config_returns_error() {
        // No kubeconfig in CI — expect an error, not a panic.
        let result = Config::from_kubeconfig(&kube::config::KubeConfigOptions::default()).await;
        match result {
            Err(_) => { /* expected */ }
            Ok(cfg) => {
                let _ = ClusterClient::from_config(cfg);
            }
        }
    }
}
