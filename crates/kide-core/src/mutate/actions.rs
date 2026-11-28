//! Cluster mutation actions: delete, scale, restart, cordon/uncordon.

use kube::{
    api::{ApiResource, DeleteParams, DynamicObject, Patch, PatchParams, PropagationPolicy as KubePropagation},
    Api, Client,
};
use serde_json::json;

use crate::mutate::apply::{ApplyError, ResourceTarget};

// ── PropagationPolicy ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy)]
pub enum DeletePropagation {
    Foreground,
    Background,
    Orphan,
}

impl From<DeletePropagation> for KubePropagation {
    fn from(p: DeletePropagation) -> Self {
        match p {
            DeletePropagation::Foreground => KubePropagation::Foreground,
            DeletePropagation::Background => KubePropagation::Background,
            DeletePropagation::Orphan => KubePropagation::Orphan,
        }
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

fn build_ar(group: &str, version: &str, kind: &str, plural: &str) -> ApiResource {
    ApiResource {
        group: group.to_string(),
        version: version.to_string(),
        api_version: if group.is_empty() {
            version.to_string()
        } else {
            format!("{group}/{version}")
        },
        kind: kind.to_string(),
        plural: plural.to_string(),
    }
}

fn map_err(e: kube::Error) -> ApplyError {
    match e {
        kube::Error::Api(r) => match r.code {
            409 => ApplyError::Conflict {
                managed_by: None,
                message: r.message,
            },
            403 => ApplyError::Forbidden(r.message),
            422 => ApplyError::Invalid {
                field_errors: vec![],
                message: r.message,
            },
            404 => ApplyError::NotFound(r.message),
            _ => ApplyError::Internal(r.message),
        },
        other => ApplyError::Internal(other.to_string()),
    }
}

/// RFC 3339 timestamp (UTC) using only std::time — no chrono dependency.
fn now_rfc3339() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};

    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    // Days since Unix epoch, then civil date conversion.
    let days = (secs / 86400) as i64;
    let time_secs = (secs % 86400) as u32;
    let hh = time_secs / 3600;
    let mm = (time_secs % 3600) / 60;
    let ss = time_secs % 60;

    // Civil (Gregorian) date from epoch days — Hatcher/Fliegel algorithm.
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };

    format!("{y:04}-{m:02}-{d:02}T{hh:02}:{mm:02}:{ss:02}Z")
}

// ── Public API ────────────────────────────────────────────────────────────────

/// Delete a resource.
pub async fn delete_resource(
    client: Client,
    target: ResourceTarget<'_>,
    propagation: DeletePropagation,
) -> Result<(), ApplyError> {
    let ar = build_ar(target.group, target.version, target.kind, target.plural);
    let api: Api<DynamicObject> = match target.namespace {
        Some(ns) => Api::namespaced_with(client, ns, &ar),
        None => Api::all_with(client, &ar),
    };

    let params = DeleteParams {
        propagation_policy: Some(propagation.into()),
        ..Default::default()
    };

    api.delete(target.name, &params).await.map(|_| ()).map_err(map_err)
}

/// Scale a workload to `replicas` via JSON merge patch on `spec.replicas`.
pub async fn scale_resource(client: Client, target: ResourceTarget<'_>, replicas: u32) -> Result<(), ApplyError> {
    let ar = build_ar(target.group, target.version, target.kind, target.plural);
    let api: Api<DynamicObject> = match target.namespace {
        Some(ns) => Api::namespaced_with(client, ns, &ar),
        None => Api::all_with(client, &ar),
    };

    let patch = json!({ "spec": { "replicas": replicas } });
    api.patch(target.name, &PatchParams::default(), &Patch::Merge(&patch))
        .await
        .map(|_| ())
        .map_err(map_err)
}

/// Trigger a rollout restart by patching the restartedAt annotation.
pub async fn restart_resource(client: Client, target: ResourceTarget<'_>) -> Result<(), ApplyError> {
    let ar = build_ar(target.group, target.version, target.kind, target.plural);
    let api: Api<DynamicObject> = match target.namespace {
        Some(ns) => Api::namespaced_with(client, ns, &ar),
        None => Api::all_with(client, &ar),
    };

    let ts = now_rfc3339();
    let patch = json!({
        "spec": {
            "template": {
                "metadata": {
                    "annotations": {
                        "kubectl.kubernetes.io/restartedAt": ts
                    }
                }
            }
        }
    });
    api.patch(target.name, &PatchParams::default(), &Patch::Merge(&patch))
        .await
        .map(|_| ())
        .map_err(map_err)
}

/// Patch a node's `spec.unschedulable` field.
async fn patch_node_schedulable(client: Client, name: &str, unschedulable: bool) -> Result<(), ApplyError> {
    let ar = build_ar("", "v1", "Node", "nodes");
    let api: Api<DynamicObject> = Api::all_with(client, &ar);
    let patch = json!({ "spec": { "unschedulable": unschedulable } });
    api.patch(name, &PatchParams::default(), &Patch::Merge(&patch))
        .await
        .map(|_| ())
        .map_err(map_err)
}

/// Mark a node as unschedulable (cordon).
pub async fn cordon_node(client: Client, name: &str) -> Result<(), ApplyError> {
    patch_node_schedulable(client, name, true).await
}

/// Mark a node as schedulable again (uncordon).
pub async fn uncordon_node(client: Client, name: &str) -> Result<(), ApplyError> {
    patch_node_schedulable(client, name, false).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rfc3339_format() {
        let ts = now_rfc3339();
        // Expect YYYY-MM-DDTHH:MM:SSZ
        assert_eq!(ts.len(), 20);
        assert_eq!(&ts[10..11], "T");
        assert_eq!(&ts[19..20], "Z");
    }
}
