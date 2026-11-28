use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{ipc::Channel, State};
use uuid::Uuid;

use crate::state::AppState;

// ── Identifiers ───────────────────────────────────────────────────────────────

/// Opaque identifier for an events-watch session.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct EventsWatchId(pub String);

impl EventsWatchId {
    #[allow(dead_code)]
    pub fn new() -> Self {
        EventsWatchId(Uuid::new_v4().to_string())
    }
}

// ── Payload ───────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct K8sEventEntry {
    pub namespace: String,
    pub name: String,
    pub reason: String,
    pub message: String,
    pub kind: String,
    pub involved_object: String,
    pub event_type: String,
    pub count: u32,
    pub first_time: Option<String>,
    pub last_time: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EventsBatch {
    pub events: Vec<K8sEventEntry>,
}

// ── Errors ────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Type)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum EventsWatchError {
    NotConnected { cluster_id: String },
    Internal { message: String },
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Start watching Kubernetes events. Returns a watch id. Delivers batches via channel.
#[tauri::command]
#[specta::specta]
pub async fn watch_k8s_events(
    _state: State<'_, AppState>,
    cluster_id: String,
    namespace: Option<String>,
    _channel: Channel<EventsBatch>,
) -> Result<EventsWatchId, EventsWatchError> {
    let _ = (cluster_id, namespace);
    Err(EventsWatchError::Internal {
        message: "not implemented — M5-03 will replace this stub".into(),
    })
}

/// Stop an active events-watch session.
#[tauri::command]
#[specta::specta]
pub async fn stop_events_watch(_state: State<'_, AppState>, id: EventsWatchId) -> Result<(), EventsWatchError> {
    let _ = id;
    Ok(())
}
