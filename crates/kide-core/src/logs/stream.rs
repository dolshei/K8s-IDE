use std::sync::Arc;

use futures::{io::AsyncBufReadExt, StreamExt};
use k8s_openapi::api::core::v1::Pod;
use kube::{api::LogParams, Api, Client};
use thiserror::Error;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

#[derive(Debug, Error)]
pub enum LogError {
    #[error("kube API error: {0}")]
    Kube(#[from] kube::Error),
}

pub struct LogStreamParams {
    pub follow: bool,
    pub since_seconds: Option<i32>,
    pub tail_lines: Option<i32>,
    pub previous: bool,
    pub timestamps: bool,
}

/// Stream log lines from a single container.
///
/// Lines are sent unbuffered to `tx`; the caller is responsible for batching.
/// The task exits when `cancel` fires, the upstream stream ends, or the receiver
/// drops.
pub async fn stream_container_logs(
    client: Arc<Client>,
    namespace: &str,
    pod_name: &str,
    container: &str,
    params: LogStreamParams,
    tx: mpsc::Sender<String>,
    cancel: CancellationToken,
) -> Result<(), LogError> {
    let api: Api<Pod> = Api::namespaced((*client).clone(), namespace);
    let log_params = LogParams {
        container: Some(container.to_string()),
        follow: params.follow,
        since_seconds: params.since_seconds.map(|s| s as i64),
        tail_lines: params.tail_lines.map(|t| t as i64),
        previous: params.previous,
        timestamps: params.timestamps,
        ..Default::default()
    };

    let raw = api.log_stream(pod_name, &log_params).await?;
    let mut lines = raw.lines().fuse();

    loop {
        tokio::select! {
            biased;
            () = cancel.cancelled() => break,
            item = lines.next() => {
                match item {
                    None => break,
                    Some(Err(e)) => {
                        tracing::warn!(
                            pod = pod_name,
                            container = container,
                            error = %e,
                            "log stream error"
                        );
                        break;
                    }
                    Some(Ok(line)) => {
                        if tx.send(line).await.is_err() {
                            return Ok(());
                        }
                    }
                }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn log_stream_params_fields() {
        let p = LogStreamParams {
            follow: true,
            since_seconds: Some(60),
            tail_lines: Some(100),
            previous: false,
            timestamps: true,
        };
        assert!(p.follow);
        assert_eq!(p.since_seconds, Some(60));
        assert_eq!(p.tail_lines, Some(100));
        assert!(!p.previous);
        assert!(p.timestamps);
    }

    #[test]
    fn log_error_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<LogError>();
    }
}
