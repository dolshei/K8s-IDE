//! Kubernetes API discovery and RBAC self-check utilities.
//!
//! All functions are pure: they accept a `kube::Client` and return data.
//! No caching is done here; callers decide how long to cache.

use k8s_openapi::api::authorization::v1::{ResourceAttributes, SelfSubjectAccessReview, SelfSubjectAccessReviewSpec};
use kube::{
    api::PostParams,
    discovery::{verbs, Discovery, Scope},
    Api, Client,
};
use thiserror::Error;
use tracing::debug;

#[derive(Debug, Error)]
pub enum DiscoveryError {
    #[error("kube error: {0}")]
    Kube(#[from] kube::Error),
}

/// Metadata about a single resource kind returned by API discovery.
#[derive(Debug, Clone)]
pub struct DiscoveredKind {
    /// API group, empty string for the core group.
    pub group: String,
    pub version: String,
    pub kind: String,
    /// Lowercase plural name, e.g. "pods".
    pub plural: String,
    pub namespaced: bool,
    /// Verbs supported by this resource: list, get, watch, create, …
    pub verbs: Vec<String>,
}

/// Result of a SelfSubjectAccessReview RBAC check.
#[derive(Debug, Clone)]
pub struct AccessCheckResult {
    pub allowed: bool,
    /// Optional denial reason from the server.
    pub reason: Option<String>,
}

/// Discover all resource kinds available on the cluster.
///
/// Uses the aggregated discovery endpoint (Kubernetes 1.26+) if available;
/// falls back to the classic N+2 request discovery otherwise.
///
/// Only kinds that support the `list` verb are included, since the resource
/// table UI requires listing.
pub async fn discover_kinds(client: Client) -> Result<Vec<DiscoveredKind>, DiscoveryError> {
    let discovery = try_aggregated(client.clone()).await.unwrap_or_else(|_| None);

    let discovery = match discovery {
        Some(d) => d,
        None => {
            debug!("falling back to classic discovery");
            Discovery::new(client).run().await?
        }
    };

    let mut kinds = Vec::new();
    for group in discovery.groups() {
        for (ar, caps) in group.recommended_resources() {
            if !caps.supports_operation(verbs::LIST) {
                continue;
            }
            kinds.push(DiscoveredKind {
                group: ar.group.clone(),
                version: ar.version.clone(),
                kind: ar.kind.clone(),
                plural: ar.plural.clone(),
                namespaced: caps.scope == Scope::Namespaced,
                verbs: caps.operations.clone(),
            });
        }
    }

    // Stable sort: core group first, then alphabetical by group/version/kind.
    kinds.sort_by(|a, b| {
        let ga = if a.group.is_empty() { "\x00" } else { &a.group };
        let gb = if b.group.is_empty() { "\x00" } else { &b.group };
        ga.cmp(gb).then(a.version.cmp(&b.version)).then(a.kind.cmp(&b.kind))
    });

    Ok(kinds)
}

/// Check whether the current service account / user may perform `verb` on
/// `resource` (optionally in `namespace`).
///
/// Uses `SelfSubjectAccessReview` — no cluster admin privileges required.
pub async fn check_access(
    client: Client,
    verb: &str,
    group: &str,
    resource: &str,
    namespace: Option<&str>,
) -> Result<AccessCheckResult, DiscoveryError> {
    let sar = SelfSubjectAccessReview {
        spec: SelfSubjectAccessReviewSpec {
            resource_attributes: Some(ResourceAttributes {
                verb: Some(verb.to_string()),
                group: Some(group.to_string()),
                resource: Some(resource.to_string()),
                namespace: namespace.map(str::to_string),
                ..Default::default()
            }),
            non_resource_attributes: None,
        },
        ..Default::default()
    };

    let api: Api<SelfSubjectAccessReview> = Api::all(client);
    let result = api.create(&PostParams::default(), &sar).await?;

    let (allowed, reason) = result.status.map(|s| (s.allowed, s.reason)).unwrap_or((false, None));

    Ok(AccessCheckResult { allowed, reason })
}

/// Convert a kind name to its lowercase plural form for use in RBAC resource fields.
///
/// Handles common English pluralization rules used by the Kubernetes API.
/// For CRDs with unusual plural forms, prefer using the plural from discovery.
pub fn kind_to_plural(kind: &str) -> String {
    let word = kind.to_ascii_lowercase();
    if word == "endpoints" || word == "endpointslices" {
        return word;
    }
    if word.ends_with('s') || word.ends_with('x') || word.ends_with('z') || word.ends_with("ch") || word.ends_with("sh")
    {
        return format!("{word}es");
    }
    if word.ends_with('y') {
        let stem = &word[..word.len() - 1];
        return format!("{stem}ies");
    }
    format!("{word}s")
}

/// Try the aggregated discovery endpoint; return None if unsupported.
async fn try_aggregated(client: Client) -> Result<Option<Discovery>, DiscoveryError> {
    match Discovery::new(client).run_aggregated().await {
        Ok(d) => Ok(Some(d)),
        Err(e) => {
            // 404 or 406 means the server doesn't support aggregated discovery.
            let is_unsupported = e.to_string().contains("404") || e.to_string().contains("406");
            if is_unsupported {
                Ok(None)
            } else {
                Err(DiscoveryError::Kube(e))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovered_kind_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<DiscoveredKind>();
        assert_send_sync::<AccessCheckResult>();
    }

    #[test]
    fn access_check_result_clone() {
        let r = AccessCheckResult {
            allowed: true,
            reason: Some("RBAC: allowed by ClusterRole".to_string()),
        };
        let r2 = r.clone();
        assert_eq!(r2.allowed, r.allowed);
        assert_eq!(r2.reason, r.reason);
    }

    #[test]
    fn discovered_kind_clone() {
        let k = DiscoveredKind {
            group: "apps".to_string(),
            version: "v1".to_string(),
            kind: "Deployment".to_string(),
            plural: "deployments".to_string(),
            namespaced: true,
            verbs: vec!["list".to_string(), "get".to_string()],
        };
        let k2 = k.clone();
        assert_eq!(k2.kind, k.kind);
        assert_eq!(k2.namespaced, k.namespaced);
    }

    #[test]
    fn kind_to_plural_common_cases() {
        assert_eq!(kind_to_plural("Pod"), "pods");
        assert_eq!(kind_to_plural("Deployment"), "deployments");
        assert_eq!(kind_to_plural("Ingress"), "ingresses");
        assert_eq!(kind_to_plural("NetworkPolicy"), "networkpolicies");
        assert_eq!(kind_to_plural("Endpoints"), "endpoints");
        assert_eq!(kind_to_plural("EndpointSlice"), "endpointslices");
        assert_eq!(kind_to_plural("ConfigMap"), "configmaps");
        assert_eq!(kind_to_plural("Node"), "nodes");
        assert_eq!(kind_to_plural("Namespace"), "namespaces");
    }

    #[test]
    fn sort_puts_core_group_first() {
        let mut kinds = [
            DiscoveredKind {
                group: "apps".to_string(),
                version: "v1".to_string(),
                kind: "Deployment".to_string(),
                plural: "deployments".to_string(),
                namespaced: true,
                verbs: vec!["list".to_string()],
            },
            DiscoveredKind {
                group: "".to_string(),
                version: "v1".to_string(),
                kind: "Pod".to_string(),
                plural: "pods".to_string(),
                namespaced: true,
                verbs: vec!["list".to_string()],
            },
        ];
        kinds.sort_by(|a, b| {
            let ga = if a.group.is_empty() { "\x00" } else { &a.group };
            let gb = if b.group.is_empty() { "\x00" } else { &b.group };
            ga.cmp(gb).then(a.version.cmp(&b.version)).then(a.kind.cmp(&b.kind))
        });
        assert_eq!(kinds[0].kind, "Pod");
        assert_eq!(kinds[1].kind, "Deployment");
    }
}
