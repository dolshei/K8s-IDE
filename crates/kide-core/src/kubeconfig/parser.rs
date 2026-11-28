//! Parses kubeconfig files and derives a stable ClusterId per context.

use kube::config::{Kubeconfig, KubeconfigError as KubeError};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use thiserror::Error;

/// Opaque, stable cluster identifier (SHA-256 hex of `server\0context_name`).
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct ClusterId(pub String);

impl std::fmt::Display for ClusterId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

/// A single resolved kubeconfig context with its cluster information.
#[derive(Debug, Clone)]
pub struct KubeContext {
    pub cluster_id: ClusterId,
    pub context_name: String,
    pub server_url: String,
    pub namespace: Option<String>,
    pub source_path: PathBuf,
}

#[derive(Debug, Error)]
pub enum KubeconfigError {
    #[error("I/O error reading '{path}': {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("kubeconfig parse error in '{path}': {source}")]
    Parse {
        path: PathBuf,
        #[source]
        source: Box<KubeError>,
    },
    #[error("kubeconfig YAML error: {0}")]
    Yaml(#[from] serde_yaml::Error),
    #[error("file watch error: {0}")]
    Watch(#[from] notify::Error),
}

/// Derives a deterministic ClusterId from a server URL and context name.
pub fn cluster_id(server: &str, context_name: &str) -> ClusterId {
    let mut hasher = Sha256::new();
    hasher.update(server.as_bytes());
    hasher.update(b"\x00");
    hasher.update(context_name.as_bytes());
    ClusterId(hex::encode(hasher.finalize()))
}

/// Parses a kubeconfig file and returns all resolvable contexts.
///
/// Contexts whose referenced cluster has no `server` field are skipped.
pub fn parse_file(path: &Path) -> Result<Vec<KubeContext>, KubeconfigError> {
    let kubeconfig = Kubeconfig::read_from(path).map_err(|source| KubeconfigError::Parse {
        path: path.to_owned(),
        source: Box::new(source),
    })?;

    let mut out = Vec::new();

    for named_ctx in &kubeconfig.contexts {
        let ctx = match &named_ctx.context {
            Some(c) => c,
            None => {
                tracing::debug!(context = %named_ctx.name, "skipping context with no body");
                continue;
            }
        };

        let server = kubeconfig
            .clusters
            .iter()
            .find(|nc| nc.name == ctx.cluster)
            .and_then(|nc| nc.cluster.as_ref())
            .and_then(|c| c.server.as_deref());

        let Some(server_url) = server else {
            tracing::debug!(
                context = %named_ctx.name,
                cluster = %ctx.cluster,
                "skipping context: cluster has no server URL"
            );
            continue;
        };

        out.push(KubeContext {
            cluster_id: cluster_id(server_url, &named_ctx.name),
            context_name: named_ctx.name.clone(),
            server_url: server_url.to_owned(),
            namespace: ctx.namespace.clone(),
            source_path: path.to_owned(),
        });
    }

    Ok(out)
}

/// A single context ready to be persisted, with auth kind already resolved.
#[derive(Debug, Clone)]
pub struct ImportEntry {
    pub cluster_id: ClusterId,
    pub context_name: String,
    pub server_url: String,
    pub auth_kind: crate::auth::AuthKind,
    pub source_path: PathBuf,
}

/// Parse a kubeconfig file and return all importable context entries.
pub fn import_from_path(path: &Path) -> Result<Vec<ImportEntry>, KubeconfigError> {
    let kubeconfig = Kubeconfig::read_from(path).map_err(|source| KubeconfigError::Parse {
        path: path.to_owned(),
        source: Box::new(source),
    })?;
    Ok(extract_entries(&kubeconfig, path))
}

/// Parse kubeconfig YAML text and return all importable context entries.
///
/// `source_path` is recorded as the origin (may be a placeholder path).
pub fn import_from_yaml(yaml: &str, source_path: &Path) -> Result<Vec<ImportEntry>, KubeconfigError> {
    let kubeconfig: Kubeconfig = serde_yaml::from_str(yaml)?;
    Ok(extract_entries(&kubeconfig, source_path))
}

fn extract_entries(kubeconfig: &Kubeconfig, source_path: &Path) -> Vec<ImportEntry> {
    let mut out = Vec::new();
    for named_ctx in &kubeconfig.contexts {
        let ctx = match &named_ctx.context {
            Some(c) => c,
            None => continue,
        };
        let server = kubeconfig
            .clusters
            .iter()
            .find(|nc| nc.name == ctx.cluster)
            .and_then(|nc| nc.cluster.as_ref())
            .and_then(|c| c.server.as_deref());
        let Some(server_url) = server else { continue };

        let user_name = ctx.user.as_deref().unwrap_or("");
        let auth_kind = crate::auth::detect_auth_kind_for_user(kubeconfig, user_name);
        out.push(ImportEntry {
            cluster_id: cluster_id(server_url, &named_ctx.name),
            context_name: named_ctx.name.clone(),
            server_url: server_url.to_owned(),
            auth_kind,
            source_path: source_path.to_owned(),
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(name: &str) -> PathBuf {
        let mut p = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        p.push("src/kubeconfig/testdata");
        p.push(name);
        p
    }

    // ── ClusterId ──────────────────────────────────────────────────────────

    #[test]
    fn cluster_id_is_deterministic() {
        let a = cluster_id("https://k8s.example.com", "prod");
        let b = cluster_id("https://k8s.example.com", "prod");
        assert_eq!(a, b);
    }

    #[test]
    fn cluster_id_differs_by_server() {
        let a = cluster_id("https://k8s.example.com", "prod");
        let b = cluster_id("https://other.example.com", "prod");
        assert_ne!(a, b);
    }

    #[test]
    fn cluster_id_differs_by_name() {
        let a = cluster_id("https://k8s.example.com", "prod");
        let b = cluster_id("https://k8s.example.com", "staging");
        assert_ne!(a, b);
    }

    #[test]
    fn cluster_id_is_hex_sha256() {
        let id = cluster_id("https://k8s.example.com", "ctx");
        assert_eq!(id.0.len(), 64);
        assert!(id.0.chars().all(|c| c.is_ascii_hexdigit()));
    }

    // ── parse_file ─────────────────────────────────────────────────────────

    #[test]
    fn parse_single_context() {
        let ctxs = parse_file(&fixture("single-context.yaml")).unwrap();
        assert_eq!(ctxs.len(), 1);
        assert_eq!(ctxs[0].context_name, "minikube");
        assert_eq!(ctxs[0].server_url, "https://192.168.49.2:8443");
        assert_eq!(ctxs[0].namespace, None);
    }

    #[test]
    fn parse_multi_context() {
        let ctxs = parse_file(&fixture("multi-context.yaml")).unwrap();
        assert_eq!(ctxs.len(), 3);
        let names: Vec<&str> = ctxs.iter().map(|c| c.context_name.as_str()).collect();
        assert!(names.contains(&"dev"));
        assert!(names.contains(&"staging"));
        assert!(names.contains(&"prod"));
    }

    #[test]
    fn parse_context_with_namespace() {
        let ctxs = parse_file(&fixture("context-with-namespace.yaml")).unwrap();
        let ctx = ctxs.iter().find(|c| c.context_name == "app-ns").unwrap();
        assert_eq!(ctx.namespace.as_deref(), Some("my-namespace"));
    }

    #[test]
    fn parse_skips_context_without_server() {
        let ctxs = parse_file(&fixture("missing-server.yaml")).unwrap();
        assert!(ctxs.is_empty());
    }

    #[test]
    fn parse_empty_kubeconfig() {
        let ctxs = parse_file(&fixture("empty.yaml")).unwrap();
        assert!(ctxs.is_empty());
    }

    #[test]
    fn cluster_ids_unique_across_multi_context() {
        let ctxs = parse_file(&fixture("multi-context.yaml")).unwrap();
        let ids: std::collections::HashSet<_> = ctxs.iter().map(|c| &c.cluster_id).collect();
        assert_eq!(ids.len(), ctxs.len(), "every context must have a unique ClusterId");
    }

    #[test]
    fn cluster_id_stable_across_calls() {
        let first = parse_file(&fixture("single-context.yaml")).unwrap();
        let second = parse_file(&fixture("single-context.yaml")).unwrap();
        assert_eq!(first[0].cluster_id, second[0].cluster_id);
    }

    #[test]
    fn error_on_bad_yaml() {
        let result = parse_file(&fixture("bad-yaml.yaml"));
        assert!(result.is_err());
    }
}
