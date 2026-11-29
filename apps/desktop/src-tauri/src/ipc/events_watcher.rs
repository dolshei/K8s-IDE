use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{ipc::Channel, State};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use kide_core::kubeconfig::ClusterId;

use crate::state::AppState;

// ── Identifiers ───────────────────────────────────────────────────────────────

/// Opaque identifier for an events-watch session.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct EventsWatchId(pub String);

impl EventsWatchId {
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
    state: State<'_, AppState>,
    cluster_id: String,
    namespace: Option<String>,
    channel: Channel<EventsBatch>,
) -> Result<EventsWatchId, EventsWatchError> {
    let client = state
        .connection
        .get_client(&ClusterId(cluster_id.clone()))
        .await
        .ok_or_else(|| EventsWatchError::NotConnected {
            cluster_id: cluster_id.clone(),
        })?;

    let id = EventsWatchId::new();
    let cancel = CancellationToken::new();
    let cancel_child = cancel.child_token();

    let task = tokio::spawn(async move {
        kide_core::events::stream_events((*client).clone(), namespace, cancel_child, |items| {
            let entries = items
                .into_iter()
                .map(|item| K8sEventEntry {
                    namespace: item.namespace,
                    name: item.name,
                    reason: item.reason,
                    message: item.message,
                    kind: item.kind,
                    involved_object: item.involved_object,
                    event_type: item.event_type,
                    count: item.count,
                    first_time: item.first_time,
                    last_time: item.last_time,
                })
                .collect();
            let _ = channel.send(EventsBatch { events: entries });
        })
        .await;
    });

    state.events_watch_manager.insert(id.clone(), cancel, task).await;

    tracing::debug!(id = %id.0, cluster = %cluster_id, "k8s events watch started");

    Ok(id)
}

/// Stop an active events-watch session.
#[tauri::command]
#[specta::specta]
pub async fn stop_events_watch(state: State<'_, AppState>, id: EventsWatchId) -> Result<(), EventsWatchError> {
    state.events_watch_manager.remove(&id).await;
    Ok(())
}
