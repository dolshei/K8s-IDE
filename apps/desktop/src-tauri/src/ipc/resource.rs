use kide_core::discovery;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;
use tracing::warn;

use crate::state::AppState;

use super::cluster::ClusterId;

// ── Resource reference ───────────────────────────────────────────────────────

/// Fully-qualified pointer to a Kubernetes resource or resource kind.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResourceRef {
    pub cluster_id: ClusterId,
    /// API group, empty string for core group ("").
    pub group: String,
    pub version: String,
    pub kind: String,
    /// None means cluster-scoped or "all namespaces".
    pub namespace: Option<String>,
    /// None when referring to the kind itself rather than a specific object.
    pub name: Option<String>,
}

// ── Resource kind metadata ───────────────────────────────────────────────────

/// Describes a resource kind returned by API discovery.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResourceKindInfo {
    pub group: String,
    pub version: String,
    pub kind: String,
    /// Lowercase plural name, e.g. "pods".
    pub plural: String,
    pub namespaced: bool,
    /// Verbs supported: list, get, watch, create, update, patch, delete, …
    pub verbs: Vec<String>,
    /// Columns to display in list tables (from server-side printer columns).
    pub printer_columns: Vec<PrinterColumn>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PrinterColumn {
    pub name: String,
    /// JSONPath expression relative to the object.
    pub json_path: String,
    pub column_type: String,
    pub priority: i32,
}

// ── Resource object ──────────────────────────────────────────────────────────

/// A generic Kubernetes resource as a JSON value.
/// Using `serde_json::Value` serialized as a JSON string keeps specta happy.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResourceObject {
    /// Serialised JSON of the full object.
    pub raw_json: String,
    /// Extracted from metadata for quick access.
    pub name: String,
    pub namespace: Option<String>,
    pub uid: String,
    pub resource_version: String,
    pub creation_timestamp: Option<String>,
    /// Label map serialised as "key=value,…" for simple display.
    pub labels: Vec<LabelEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct LabelEntry {
    pub key: String,
    pub value: String,
}

// ── Watch events ─────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "type", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ResourceEvent {
    Added {
        object: ResourceObject,
    },
    Modified {
        object: ResourceObject,
    },
    Deleted {
        uid: String,
    },
    /// Sent once after the initial list is complete.
    Synced,
}

impl tauri_specta::Event for ResourceEvent {
    const NAME: &'static str = "resource-event";
}

// ── RBAC check result ────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CanIResult {
    pub allowed: bool,
    pub reason: Option<String>,
}

// ── Subscription handle ──────────────────────────────────────────────────────

/// Opaque subscription id returned by subscribe_resource_list.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct SubscriptionId(pub String);

// ── IPC commands (stubs) ─────────────────────────────────────────────────────

/// Return all resource kinds available on the connected cluster.
/// Returns an empty list (and no error) if the cluster is not connected.
#[tauri::command]
#[specta::specta]
pub async fn list_kinds(cluster_id: ClusterId, state: State<'_, AppState>) -> Result<Vec<ResourceKindInfo>, String> {
    let core_id = kide_core::kubeconfig::ClusterId(cluster_id.0.clone());
    let Some(client) = state.connection.get_client(&core_id).await else {
        return Ok(Vec::new());
    };
    let kinds = discovery::discover_kinds((*client).clone())
        .await
        .map_err(|e| e.to_string())?;
    Ok(kinds
        .into_iter()
        .map(|k| ResourceKindInfo {
            group: k.group,
            version: k.version,
            kind: k.kind,
            plural: k.plural,
            namespaced: k.namespaced,
            verbs: k.verbs,
            printer_columns: Vec::new(),
        })
        .collect())
}

/// Fetch a single resource by its fully-qualified ref.
#[tauri::command]
#[specta::specta]
pub async fn get_resource(
    resource_ref: ResourceRef,
    _state: State<'_, AppState>,
) -> Result<Option<ResourceObject>, String> {
    // M2-03 will implement real fetch from cache.
    let _ = resource_ref;
    Ok(None)
}

/// Start a watch subscription for a resource kind.
/// Events are delivered via the `resource-event` Tauri event, tagged with
/// the returned `SubscriptionId`.
#[tauri::command]
#[specta::specta]
pub async fn subscribe_resource_list(
    resource_ref: ResourceRef,
    _state: State<'_, AppState>,
) -> Result<SubscriptionId, String> {
    // M2-03 will wire this to the watch cache.
    let _ = resource_ref;
    Ok(SubscriptionId(uuid::Uuid::new_v4().to_string()))
}

/// Cancel a watch subscription.
#[tauri::command]
#[specta::specta]
pub async fn unsubscribe_resource_list(
    subscription_id: SubscriptionId,
    _state: State<'_, AppState>,
) -> Result<(), String> {
    // M2-03 will implement.
    let _ = subscription_id;
    Ok(())
}

/// Check whether the current cluster context is allowed to perform `verb`
/// on the resource identified by `resource_ref`.
#[tauri::command]
#[specta::specta]
pub async fn can_i(verb: String, resource_ref: ResourceRef, state: State<'_, AppState>) -> Result<CanIResult, String> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let Some(client) = state.connection.get_client(&core_id).await else {
        warn!(cluster = %resource_ref.cluster_id.0, "can_i called but cluster not connected");
        return Ok(CanIResult {
            allowed: false,
            reason: Some("cluster not connected".to_string()),
        });
    };
    let resource_plural = discovery::kind_to_plural(&resource_ref.kind);
    let result = discovery::check_access(
        (*client).clone(),
        &verb,
        &resource_ref.group,
        &resource_plural,
        resource_ref.namespace.as_deref(),
    )
    .await
    .map_err(|e| e.to_string())?;
    Ok(CanIResult {
        allowed: result.allowed,
        reason: result.reason,
    })
}
