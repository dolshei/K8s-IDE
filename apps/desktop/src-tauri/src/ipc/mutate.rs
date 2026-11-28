use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;

use kide_core::mutate::{self, ApplyError, DeletePropagation, ResourceTarget};

use crate::state::AppState;

use super::resource::ResourceRef;

// ── Error types ───────────────────────────────────────────────────────────────

/// A single field validation error.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FieldError {
    pub field: String,
    pub message: String,
}

/// Errors returned by mutation commands.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "code", rename_all = "PascalCase")]
pub enum MutationError {
    Conflict {
        message: String,
        /// The field manager that owns the conflicting fields.
        #[serde(rename = "managedBy")]
        managed_by: Option<String>,
    },
    Forbidden {
        message: String,
    },
    Invalid {
        message: String,
        #[serde(rename = "fieldErrors")]
        field_errors: Vec<FieldError>,
    },
    NotFound {
        message: String,
    },
    Internal {
        message: String,
    },
}

impl MutationError {
    pub fn internal(msg: impl Into<String>) -> Self {
        MutationError::Internal { message: msg.into() }
    }
}

impl From<ApplyError> for MutationError {
    fn from(e: ApplyError) -> Self {
        match e {
            ApplyError::Conflict { message, managed_by } => MutationError::Conflict { message, managed_by },
            ApplyError::Forbidden(message) => MutationError::Forbidden { message },
            ApplyError::Invalid { message, field_errors } => MutationError::Invalid {
                message,
                field_errors: field_errors
                    .into_iter()
                    .map(|fe| FieldError {
                        field: fe.field,
                        message: fe.message,
                    })
                    .collect(),
            },
            ApplyError::NotFound(message) => MutationError::NotFound { message },
            ApplyError::Internal(message) => MutationError::Internal { message },
        }
    }
}

impl std::fmt::Display for MutationError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            MutationError::Conflict { message, .. } => write!(f, "Conflict: {message}"),
            MutationError::Forbidden { message } => write!(f, "Forbidden: {message}"),
            MutationError::Invalid { message, .. } => write!(f, "Invalid: {message}"),
            MutationError::NotFound { message } => write!(f, "NotFound: {message}"),
            MutationError::Internal { message } => write!(f, "Internal: {message}"),
        }
    }
}

// ── DiffResult ────────────────────────────────────────────────────────────────

/// A single changed field returned by dry-run diff.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DiffEntry {
    /// JSONPath-style path to the changed field.
    pub path: String,
    /// Value before the change. None means the field was added.
    pub before: Option<String>,
    /// Value after the change. None means the field was removed.
    pub after: Option<String>,
}

/// Result of preview_apply (server-side dry-run).
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DiffResult {
    pub resource_ref: ResourceRef,
    pub entries: Vec<DiffEntry>,
    /// True when the server reported SSA field-ownership conflicts.
    pub has_conflict: bool,
}

// ── PropagationPolicy ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "PascalCase")]
pub enum PropagationPolicy {
    Foreground,
    Background,
    Orphan,
}

// ── Mutation commands (stubs — implemented in M3-02 / M3-03) ─────────────────

/// Dry-run a Server-Side Apply and return a normalised diff.
/// Returns the diff between the current live state and what would be applied.
#[tauri::command]
#[specta::specta]
pub async fn preview_apply(
    resource_ref: ResourceRef,
    yaml: String,
    state: State<'_, AppState>,
) -> Result<DiffResult, MutationError> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let client = state
        .connection
        .get_client(&core_id)
        .await
        .ok_or_else(|| MutationError::internal("cluster not connected"))?;

    let name = resource_ref
        .name
        .as_deref()
        .ok_or_else(|| MutationError::internal("resource name required for apply"))?;
    let plural = kide_core::discovery::kind_to_plural(&resource_ref.kind);

    let target = ResourceTarget {
        group: &resource_ref.group,
        version: &resource_ref.version,
        kind: &resource_ref.kind,
        plural: &plural,
        namespace: resource_ref.namespace.as_deref(),
        name,
    };
    let result = mutate::preview_apply((*client).clone(), target, &yaml)
        .await
        .map_err(MutationError::from)?;

    Ok(DiffResult {
        resource_ref,
        entries: result
            .entries
            .into_iter()
            .map(|e| DiffEntry {
                path: e.path,
                before: e.before,
                after: e.after,
            })
            .collect(),
        has_conflict: result.has_conflict,
    })
}

/// Apply a resource via Server-Side Apply.
/// `force` forces ownership of conflicting fields.
#[tauri::command]
#[specta::specta]
pub async fn apply_resource(
    resource_ref: ResourceRef,
    yaml: String,
    force: bool,
    state: State<'_, AppState>,
) -> Result<(), MutationError> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let client = state
        .connection
        .get_client(&core_id)
        .await
        .ok_or_else(|| MutationError::internal("cluster not connected"))?;

    let name = resource_ref
        .name
        .as_deref()
        .ok_or_else(|| MutationError::internal("resource name required for apply"))?;
    let plural = kide_core::discovery::kind_to_plural(&resource_ref.kind);

    let target = ResourceTarget {
        group: &resource_ref.group,
        version: &resource_ref.version,
        kind: &resource_ref.kind,
        plural: &plural,
        namespace: resource_ref.namespace.as_deref(),
        name,
    };
    mutate::apply_resource((*client).clone(), target, &yaml, force)
        .await
        .map_err(MutationError::from)
}

/// Delete one or more resources.
#[tauri::command]
#[specta::specta]
pub async fn delete_resources(
    refs: Vec<ResourceRef>,
    propagation: PropagationPolicy,
    state: State<'_, AppState>,
) -> Result<(), MutationError> {
    let dp = match propagation {
        PropagationPolicy::Foreground => DeletePropagation::Foreground,
        PropagationPolicy::Background => DeletePropagation::Background,
        PropagationPolicy::Orphan => DeletePropagation::Orphan,
    };

    for resource_ref in refs {
        let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
        let client = state
            .connection
            .get_client(&core_id)
            .await
            .ok_or_else(|| MutationError::internal("cluster not connected"))?;

        let name = resource_ref
            .name
            .as_deref()
            .ok_or_else(|| MutationError::internal("resource name required for delete"))?;
        let plural = kide_core::discovery::kind_to_plural(&resource_ref.kind);

        let target = ResourceTarget {
            group: &resource_ref.group,
            version: &resource_ref.version,
            kind: &resource_ref.kind,
            plural: &plural,
            namespace: resource_ref.namespace.as_deref(),
            name,
        };
        mutate::delete_resource((*client).clone(), target, dp)
            .await
            .map_err(MutationError::from)?;
    }
    Ok(())
}

/// Scale a workload to `replicas`.
#[tauri::command]
#[specta::specta]
pub async fn scale_resource(
    resource_ref: ResourceRef,
    replicas: u32,
    state: State<'_, AppState>,
) -> Result<(), MutationError> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let client = state
        .connection
        .get_client(&core_id)
        .await
        .ok_or_else(|| MutationError::internal("cluster not connected"))?;

    let name = resource_ref
        .name
        .as_deref()
        .ok_or_else(|| MutationError::internal("resource name required for scale"))?;
    let plural = kide_core::discovery::kind_to_plural(&resource_ref.kind);

    let target = ResourceTarget {
        group: &resource_ref.group,
        version: &resource_ref.version,
        kind: &resource_ref.kind,
        plural: &plural,
        namespace: resource_ref.namespace.as_deref(),
        name,
    };
    mutate::scale_resource((*client).clone(), target, replicas)
        .await
        .map_err(MutationError::from)
}

/// Trigger a rollout restart by patching the restartedAt annotation.
#[tauri::command]
#[specta::specta]
pub async fn restart_resource(resource_ref: ResourceRef, state: State<'_, AppState>) -> Result<(), MutationError> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let client = state
        .connection
        .get_client(&core_id)
        .await
        .ok_or_else(|| MutationError::internal("cluster not connected"))?;

    let name = resource_ref
        .name
        .as_deref()
        .ok_or_else(|| MutationError::internal("resource name required for restart"))?;
    let plural = kide_core::discovery::kind_to_plural(&resource_ref.kind);

    let target = ResourceTarget {
        group: &resource_ref.group,
        version: &resource_ref.version,
        kind: &resource_ref.kind,
        plural: &plural,
        namespace: resource_ref.namespace.as_deref(),
        name,
    };
    mutate::restart_resource((*client).clone(), target)
        .await
        .map_err(MutationError::from)
}

/// Mark a node as unschedulable (cordon).
#[tauri::command]
#[specta::specta]
pub async fn cordon_node(resource_ref: ResourceRef, state: State<'_, AppState>) -> Result<(), MutationError> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let client = state
        .connection
        .get_client(&core_id)
        .await
        .ok_or_else(|| MutationError::internal("cluster not connected"))?;

    let name = resource_ref
        .name
        .as_deref()
        .ok_or_else(|| MutationError::internal("node name required for cordon"))?;
    mutate::cordon_node((*client).clone(), name)
        .await
        .map_err(MutationError::from)
}

/// Mark a node as schedulable again (uncordon).
#[tauri::command]
#[specta::specta]
pub async fn uncordon_node(resource_ref: ResourceRef, state: State<'_, AppState>) -> Result<(), MutationError> {
    let core_id = kide_core::kubeconfig::ClusterId(resource_ref.cluster_id.0.clone());
    let client = state
        .connection
        .get_client(&core_id)
        .await
        .ok_or_else(|| MutationError::internal("cluster not connected"))?;

    let name = resource_ref
        .name
        .as_deref()
        .ok_or_else(|| MutationError::internal("node name required for uncordon"))?;
    mutate::uncordon_node((*client).clone(), name)
        .await
        .map_err(MutationError::from)
}
