//! Core Kubernetes port-forwarding: bind a local TCP port and tunnel to a pod.

use std::sync::Arc;

use k8s_openapi::api::core::v1::{Pod, Service};
use kube::{api::ListParams, Api, Client};
use thiserror::Error;
use tokio::net::{TcpListener, TcpStream};
use tokio_util::sync::CancellationToken;

#[derive(Debug, Error)]
pub enum PortForwardError {
    #[error("failed to bind port {port}: {source}")]
    Bind {
        port: u16,
        #[source]
        source: std::io::Error,
    },
    #[error("service not found: {namespace}/{name}")]
    ServiceNotFound { namespace: String, name: String },
    #[error("no ready pods for service {namespace}/{name}")]
    NoPods { namespace: String, name: String },
    #[error("kube error: {0}")]
    Kube(#[from] kube::Error),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
}

/// Bind `local_port` on localhost, returning the listener.
pub async fn bind_listener(local_port: u16) -> Result<TcpListener, PortForwardError> {
    TcpListener::bind(("127.0.0.1", local_port))
        .await
        .map_err(|e| PortForwardError::Bind {
            port: local_port,
            source: e,
        })
}

/// Return the name of a Running pod that backs `service_name`.
pub async fn resolve_service_pod(
    client: Arc<Client>,
    namespace: &str,
    service_name: &str,
) -> Result<String, PortForwardError> {
    let services: Api<Service> = Api::namespaced((*client).clone(), namespace);
    let svc = services
        .get(service_name)
        .await
        .map_err(|_| PortForwardError::ServiceNotFound {
            namespace: namespace.to_owned(),
            name: service_name.to_owned(),
        })?;

    let selector = svc.spec.and_then(|s| s.selector).unwrap_or_default();
    let label_selector = selector
        .iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join(",");

    let pods: Api<Pod> = Api::namespaced((*client).clone(), namespace);
    let lp = if label_selector.is_empty() {
        ListParams::default()
    } else {
        ListParams::default().labels(&label_selector)
    };
    let list = pods.list(&lp).await?;

    list.items
        .into_iter()
        .find(|p| {
            p.status.as_ref().and_then(|s| s.phase.as_deref()) == Some("Running")
        })
        .and_then(|p| p.metadata.name)
        .ok_or_else(|| PortForwardError::NoPods {
            namespace: namespace.to_owned(),
            name: service_name.to_owned(),
        })
}

/// Accept connections on `listener` and forward each to `pod_name:remote_port`.
///
/// Returns when `cancel` is signalled or the listener fails. Per-connection errors
/// are logged and the loop continues.
pub async fn run_accept_loop(
    listener: TcpListener,
    client: Arc<Client>,
    namespace: String,
    pod_name: String,
    remote_port: u16,
    cancel: CancellationToken,
) {
    loop {
        tokio::select! {
            _ = cancel.cancelled() => break,
            result = listener.accept() => {
                match result {
                    Ok((socket, addr)) => {
                        tracing::debug!(%addr, pod = %pod_name, remote_port, "port-forward connection");
                        let c = client.clone();
                        let ns = namespace.clone();
                        let pod = pod_name.clone();
                        tokio::spawn(async move {
                            if let Err(e) =
                                handle_connection(c, &ns, &pod, remote_port, socket).await
                            {
                                tracing::debug!(error = %e, "port-forward connection closed with error");
                            }
                        });
                    }
                    Err(e) => {
                        tracing::warn!(error = %e, "port-forward listener error");
                        break;
                    }
                }
            }
        }
    }
}

async fn handle_connection(
    client: Arc<Client>,
    namespace: &str,
    pod_name: &str,
    remote_port: u16,
    mut socket: TcpStream,
) -> Result<(), PortForwardError> {
    let pods: Api<Pod> = Api::namespaced((*client).clone(), namespace);
    let mut pf = pods.portforward(pod_name, &[remote_port]).await?;
    let mut stream = pf.take_stream(remote_port).ok_or_else(|| {
        PortForwardError::Io(std::io::Error::new(
            std::io::ErrorKind::BrokenPipe,
            format!("kube portforward did not allocate stream for port {remote_port}"),
        ))
    })?;
    let _ = tokio::io::copy_bidirectional(&mut socket, &mut stream).await;
    drop(stream);
    pf.abort();
    Ok(())
}
