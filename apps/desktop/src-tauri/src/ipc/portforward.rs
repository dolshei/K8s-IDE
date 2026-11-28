use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{Emitter, State};
use tauri_specta::Event;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use kide_core::kubeconfig::ClusterId;

use crate::state::AppState;

// ── Identifiers ───────────────────────────────────────────────────────────────

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct PortForwardId(pub String);

impl PortForwardId {
    pub fn new() -> Self {
        PortForwardId(Uuid::new_v4().to_string())
    }
}

// ── Parameters ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ForwardTarget {
    Pod { namespace: String, name: String },
    Service { namespace: String, name: String },
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PortForwardParams {
    pub cluster_id: String,
    pub target: ForwardTarget,
    pub local_port: u16,
    pub remote_port: u16,
}

// ── Status ────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum PortForwardStatus {
    Connecting,
    Active,
    Error { message: String },
    Stopped,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PortForwardInfo {
    pub id: PortForwardId,
    pub params: PortForwardParams,
    pub status: PortForwardStatus,
}

// ── Events ────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PortForwardStatusChanged {
    pub id: PortForwardId,
    pub status: PortForwardStatus,
}

impl tauri_specta::Event for PortForwardStatusChanged {
    const NAME: &'static str = "port-forward-status-changed";
}

// ── Errors ────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Type)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PortForwardError {
    NotConnected { cluster_id: String },
    BindError { port: u16, message: String },
    Internal { message: String },
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Start a port-forward session. Binds `local_port` immediately so bind errors
/// are returned synchronously. Returns the session id.
#[tauri::command]
#[specta::specta]
pub async fn start_port_forward(
    state: State<'_, AppState>,
    app: tauri::AppHandle,
    params: PortForwardParams,
) -> Result<PortForwardId, PortForwardError> {
    let cluster_id = params.cluster_id.clone();

    let client = state
        .connection
        .get_client(&ClusterId(cluster_id.clone()))
        .await
        .ok_or_else(|| PortForwardError::NotConnected {
            cluster_id: cluster_id.clone(),
        })?;

    // Resolve the pod name, performing a service lookup when needed.
    let (namespace, pod_name) = match &params.target {
        ForwardTarget::Pod { namespace, name } => (namespace.clone(), name.clone()),
        ForwardTarget::Service { namespace, name } => {
            let pod = kide_core::portforward::resolve_service_pod(client.clone(), namespace, name)
                .await
                .map_err(|e| PortForwardError::Internal { message: e.to_string() })?;
            (namespace.clone(), pod)
        }
    };

    // Bind before spawning — a port-in-use error surfaces here, not in a background task.
    let listener = kide_core::portforward::bind_listener(params.local_port)
        .await
        .map_err(|e| match e {
            kide_core::portforward::PortForwardError::Bind { port, source } => PortForwardError::BindError {
                port,
                message: source.to_string(),
            },
            other => PortForwardError::Internal {
                message: other.to_string(),
            },
        })?;

    let id = PortForwardId::new();
    let cancel = CancellationToken::new();
    let cancel_child = cancel.child_token();

    let status = std::sync::Arc::new(std::sync::Mutex::new(PortForwardStatus::Active));

    // Port is bound — emit Active immediately.
    let _ = app.emit(
        PortForwardStatusChanged::NAME,
        &PortForwardStatusChanged {
            id: id.clone(),
            status: PortForwardStatus::Active,
        },
    );

    let id_task = id.clone();
    let status_task = status.clone();
    let app_task = app;
    let local_port = params.local_port;
    let remote_port = params.remote_port;

    let task = tokio::spawn(async move {
        kide_core::portforward::run_accept_loop(listener, client, namespace, pod_name, remote_port, cancel_child).await;

        *status_task.lock().unwrap() = PortForwardStatus::Stopped;
        let _ = app_task.emit(
            PortForwardStatusChanged::NAME,
            &PortForwardStatusChanged {
                id: id_task,
                status: PortForwardStatus::Stopped,
            },
        );
    });

    state
        .portforward_manager
        .insert(
            id.clone(),
            crate::state::PortForwardEntry {
                params,
                status,
                cancel,
                task,
            },
        )
        .await;

    tracing::debug!(
        id = %id.0,
        cluster = %cluster_id,
        local_port,
        remote_port,
        "port-forward started"
    );

    Ok(id)
}

/// Stop an active port-forward session.
#[tauri::command]
#[specta::specta]
pub async fn stop_port_forward(state: State<'_, AppState>, id: PortForwardId) -> Result<(), PortForwardError> {
    state.portforward_manager.remove(&id).await;
    Ok(())
}

/// List all active port-forward sessions for a cluster.
#[tauri::command]
#[specta::specta]
pub async fn list_port_forwards(
    state: State<'_, AppState>,
    cluster_id: String,
) -> Result<Vec<PortForwardInfo>, PortForwardError> {
    Ok(state.portforward_manager.list(&cluster_id).await)
}
