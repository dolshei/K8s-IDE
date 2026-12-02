use std::pin::Pin;
use std::sync::Arc;

use futures::{io::AsyncBufReadExt, Stream, StreamExt};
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

impl LogError {
    /// Short message for the UI: the API server's own message when there is
    /// one (e.g. "previous terminated container ... not found"), otherwise the
    /// full error text.
    pub fn user_message(&self) -> String {
        match self {
            LogError::Kube(kube::Error::Api(r)) if !r.message.is_empty() => r.message.clone(),
            LogError::Kube(e) => e.to_string(),
        }
    }
}

pub struct LogStreamParams {
    pub follow: bool,
    pub since_seconds: Option<i32>,
    pub tail_lines: Option<i32>,
    pub previous: bool,
    pub timestamps: bool,
}

/// Lines of an opened log stream.
pub type LogLines = Pin<Box<dyn Stream<Item = std::io::Result<String>> + Send>>;

fn to_log_params(container: &str, params: &LogStreamParams) -> LogParams {
    LogParams {
        container: Some(container.to_string()),
        follow: params.follow,
        since_seconds: params.since_seconds.map(i64::from),
        tail_lines: params.tail_lines.map(i64::from),
        previous: params.previous,
        timestamps: params.timestamps,
        ..Default::default()
    }
}

/// Open the log stream of a single container.
///
/// Errors from the API server (unknown container, no previous container,
/// forbidden …) are returned here, before any line is read, so the caller can
/// report them instead of showing an empty log.
pub async fn open_container_log_lines(
    client: Arc<Client>,
    namespace: &str,
    pod_name: &str,
    container: &str,
    params: &LogStreamParams,
) -> Result<LogLines, LogError> {
    let api: Api<Pod> = Api::namespaced((*client).clone(), namespace);
    let raw = api.log_stream(pod_name, &to_log_params(container, params)).await?;
    Ok(Box::pin(raw.lines()))
}

/// Forward lines of an opened stream to `tx`, unbuffered.
///
/// Returns when `cancel` fires, the stream ends or fails, or the receiver drops.
pub async fn pump_log_lines(
    lines: LogLines,
    tx: mpsc::Sender<String>,
    cancel: CancellationToken,
    pod_name: &str,
    container: &str,
) {
    let mut lines = lines.fuse();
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
                            return;
                        }
                    }
                }
            }
        }
    }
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
    let lines = open_container_log_lines(client, namespace, pod_name, container, &params).await?;
    pump_log_lines(lines, tx, cancel, pod_name, container).await;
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
    fn to_log_params_maps_previous_and_container() {
        let p = LogStreamParams {
            follow: false,
            since_seconds: None,
            tail_lines: Some(500),
            previous: true,
            timestamps: true,
        };
        let lp = to_log_params("app", &p);
        assert_eq!(lp.container.as_deref(), Some("app"));
        assert!(lp.previous);
        assert!(!lp.follow);
        assert_eq!(lp.tail_lines, Some(500));
        assert_eq!(lp.since_seconds, None);
        assert!(lp.timestamps);
    }

    #[test]
    fn user_message_prefers_api_status_message() {
        let status = kube::core::Status::failure(
            r#"previous terminated container "app" in pod "web-0" not found"#,
            "BadRequest",
        )
        .with_code(400);
        let err = LogError::Kube(kube::Error::Api(Box::new(status)));
        assert_eq!(
            err.user_message(),
            r#"previous terminated container "app" in pod "web-0" not found"#
        );
    }

    #[tokio::test]
    async fn pump_forwards_lines_until_end() {
        let lines: LogLines = Box::pin(futures::stream::iter(vec![Ok("a".to_string()), Ok("b".to_string())]));
        let (tx, mut rx) = mpsc::channel(8);
        pump_log_lines(lines, tx, CancellationToken::new(), "p", "c").await;
        assert_eq!(rx.recv().await.as_deref(), Some("a"));
        assert_eq!(rx.recv().await.as_deref(), Some("b"));
        assert_eq!(rx.recv().await, None);
    }

    #[tokio::test]
    async fn pump_stops_when_cancelled() {
        let lines: LogLines = Box::pin(futures::stream::pending());
        let (tx, _rx) = mpsc::channel(8);
        let cancel = CancellationToken::new();
        cancel.cancel();
        pump_log_lines(lines, tx, cancel, "p", "c").await;
    }

    #[test]
    fn log_error_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<LogError>();
    }
}
