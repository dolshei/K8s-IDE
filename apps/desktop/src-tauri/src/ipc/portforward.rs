use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;
use uuid::Uuid;

use crate::state::AppState;

// ── Identifiers ───────────────────────────────────────────────────────────────

/// Opaque identifier for an active port-forward session.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct PortForwardId(pub String);

impl PortForwardId {
    #[allow(dead_code)]
    pub fn new() -> Self {
        PortForwardId(Uuid::new_v4().to_string())
    }
}

// ── Parameters ────────────────────────────────────────────────────────────────

/// Which resource type to forward to.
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

/// Start a new port-forward session. Returns the session id.
#[tauri::command]
#[specta::specta]
pub async fn start_port_forward(
    _state: State<'_, AppState>,
    params: PortForwardParams,
) -> Result<PortForwardId, PortForwardError> {
    let _ = params;
    Err(PortForwardError::Internal {
        message: "not implemented — M5-02 will replace this stub".into(),
    })
}

/// Stop an active port-forward session.
#[tauri::command]
#[specta::specta]
pub async fn stop_port_forward(_state: State<'_, AppState>, id: PortForwardId) -> Result<(), PortForwardError> {
    let _ = id;
    Ok(())
}

/// List all active port-forward sessions for a cluster.
#[tauri::command]
#[specta::specta]
pub async fn list_port_forwards(
    _state: State<'_, AppState>,
    cluster_id: String,
) -> Result<Vec<PortForwardInfo>, PortForwardError> {
    let _ = cluster_id;
    Ok(vec![])
}
