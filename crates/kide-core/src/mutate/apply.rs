//! Server-Side Apply preview and commit.

use kube::{
    api::{ApiResource, DynamicObject, Patch, PatchParams},
    Api, Client,
};
use serde_json::Value;
use thiserror::Error;

use crate::mutate::diff::{compute_diff, DiffEntry};

// ── Error ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Error)]
pub enum ApplyError {
    #[error("conflict: {message}")]
    Conflict {
        message: String,
        managed_by: Option<String>,
    },
    #[error("forbidden: {0}")]
    Forbidden(String),
    #[error("invalid: {message}")]
    Invalid {
        message: String,
        field_errors: Vec<FieldValidationError>,
    },
    #[error("not found: {0}")]
    NotFound(String),
    #[error("internal: {0}")]
    Internal(String),
}

#[derive(Debug)]
pub struct FieldValidationError {
    pub field: String,
    pub message: String,
}

// ── PreviewResult ─────────────────────────────────────────────────────────────

pub struct PreviewResult {
    pub entries: Vec<DiffEntry>,
    pub has_conflict: bool,
}

/// Parameters identifying a resource to act on.
pub struct ResourceTarget<'a> {
    pub group: &'a str,
    pub version: &'a str,
    pub kind: &'a str,
    pub plural: &'a str,
    pub namespace: Option<&'a str>,
    pub name: &'a str,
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
                managed_by: extract_manager(&r.message),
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

/// Extract the field-manager name from a 409 conflict message.
/// Example: `Apply failed with 1 conflict: conflict with "kubectl": .spec.replicas`
fn extract_manager(msg: &str) -> Option<String> {
    let after = msg.find('"')?;
    let rest = &msg[after + 1..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

// ── Public API ────────────────────────────────────────────────────────────────

/// Dry-run a Server-Side Apply and return the diff between current and proposed state.
pub async fn preview_apply(
    client: Client,
    target: ResourceTarget<'_>,
    yaml: &str,
) -> Result<PreviewResult, ApplyError> {
    let ar = build_ar(target.group, target.version, target.kind, target.plural);
    let api: Api<DynamicObject> = match target.namespace {
        Some(ns) => Api::namespaced_with(client.clone(), ns, &ar),
        None => Api::all_with(client.clone(), &ar),
    };

    let value: Value = serde_yaml::from_str(yaml)
        .map_err(|e| ApplyError::Internal(format!("invalid YAML: {e}")))?;

    // Fetch current live state; treat 404 as "new resource".
    let current: Option<Value> = match api.get(target.name).await {
        Ok(obj) => Some(serde_json::to_value(obj).map_err(|e| ApplyError::Internal(e.to_string()))?),
        Err(kube::Error::Api(ref r)) if r.code == 404 => None,
        Err(e) => return Err(map_err(e)),
    };

    // SSA dry-run — first without force to detect conflicts.
    let (dry_obj, has_conflict) = {
        let params = PatchParams::apply("k8s-ide").dry_run();
        match api.patch(target.name, &params, &Patch::Apply(&value)).await {
            Ok(obj) => (obj, false),
            Err(kube::Error::Api(ref r)) if r.code == 409 => {
                // Conflict: retry with force so we still get a diff result.
                let forced = PatchParams::apply("k8s-ide").dry_run().force();
                let obj = api
                    .patch(target.name, &forced, &Patch::Apply(&value))
                    .await
                    .map_err(map_err)?;
                (obj, true)
            }
            Err(e) => return Err(map_err(e)),
        }
    };

    let proposed: Value =
        serde_json::to_value(&dry_obj).map_err(|e| ApplyError::Internal(e.to_string()))?;
    let entries = compute_diff(current.as_ref(), &proposed);

    Ok(PreviewResult { entries, has_conflict })
}

/// Apply a resource via Server-Side Apply.
/// Pass `force = true` to override conflicting field-manager ownership.
pub async fn apply_resource(
    client: Client,
    target: ResourceTarget<'_>,
    yaml: &str,
    force: bool,
) -> Result<(), ApplyError> {
    let ar = build_ar(target.group, target.version, target.kind, target.plural);
    let api: Api<DynamicObject> = match target.namespace {
        Some(ns) => Api::namespaced_with(client, ns, &ar),
        None => Api::all_with(client, &ar),
    };

    let value: Value = serde_yaml::from_str(yaml)
        .map_err(|e| ApplyError::Internal(format!("invalid YAML: {e}")))?;

    let mut params = PatchParams::apply("k8s-ide");
    if force {
        params = params.force();
    }

    api.patch(target.name, &params, &Patch::Apply(&value))
        .await
        .map(|_| ())
        .map_err(map_err)
}
