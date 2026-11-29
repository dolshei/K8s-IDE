//! Live-watch streaming for arbitrary Kubernetes resource kinds.

use futures::{stream::StreamExt, Stream};
use kube::{api::DynamicObject, discovery::ApiResource, runtime::watcher, Api, Client};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

// ── Error ────────────────────────────────────────────────────────────────────

#[derive(Debug, Error)]
pub enum WatchError {
    #[error("watch error: {0}")]
    Watcher(#[from] watcher::Error),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
}

// ── Events emitted by the stream ─────────────────────────────────────────────

/// A flattened Kubernetes object extracted from a `DynamicObject`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatchObject {
    pub raw_json: String,
    pub name: String,
    pub namespace: Option<String>,
    pub uid: String,
    pub resource_version: String,
    pub creation_timestamp: Option<String>,
    pub labels: Vec<(String, String)>,
}

/// Events produced by [`watch_resource`].
#[derive(Debug, Clone)]
pub enum WatchEvent {
    /// An object was added or modified.
    Apply(WatchObject),
    /// An object was deleted; value is the uid.
    Delete(String),
    /// Initial list is complete; cache should be published.
    InitDone,
}

// ── Public API ────────────────────────────────────────────────────────────────

/// Return a stream of [`WatchEvent`]s for the given resource kind.
pub fn watch_resource(
    client: Client,
    group: &str,
    version: &str,
    plural: &str,
    namespace: Option<&str>,
) -> impl Stream<Item = Result<WatchEvent, WatchError>> + Send {
    let ar = ApiResource {
        group: group.to_string(),
        version: version.to_string(),
        api_version: if group.is_empty() {
            version.to_string()
        } else {
            format!("{group}/{version}")
        },
        kind: String::new(),
        plural: plural.to_string(),
    };

    let api: Api<DynamicObject> = match namespace {
        Some(ns) => Api::namespaced_with(client, ns, &ar),
        None => Api::all_with(client, &ar),
    };

    watcher(api, watcher::Config::default()).filter_map(|item| async move {
        match item {
            Ok(watcher::Event::Init) => None,
            Ok(watcher::Event::Apply(obj) | watcher::Event::InitApply(obj)) => {
                Some(flatten(&obj).map(WatchEvent::Apply).map_err(WatchError::Json))
            }
            Ok(watcher::Event::Delete(obj)) => {
                let uid = obj
                    .metadata
                    .uid
                    .clone()
                    .unwrap_or_else(|| obj.metadata.name.clone().unwrap_or_default());
                Some(Ok(WatchEvent::Delete(uid)))
            }
            Ok(watcher::Event::InitDone) => Some(Ok(WatchEvent::InitDone)),
            Err(e) => Some(Err(WatchError::Watcher(e))),
        }
    })
}

// ── Helpers ───────────────────────────────────────────────────────────────────

#[cfg(test)]
pub(crate) fn flatten_test(obj: &DynamicObject) -> Result<WatchObject, serde_json::Error> {
    flatten(obj)
}

fn flatten(obj: &DynamicObject) -> Result<WatchObject, serde_json::Error> {
    let raw_json = serde_json::to_string(obj)?;
    let meta = &obj.metadata;

    let labels: Vec<(String, String)> = meta
        .labels
        .as_ref()
        .map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect())
        .unwrap_or_default();

    let creation_timestamp = meta.creation_timestamp.as_ref().and_then(|ct| {
        let v: Value = serde_json::to_value(ct).ok()?;
        v.as_str().map(str::to_string)
    });

    Ok(WatchObject {
        raw_json,
        name: meta.name.clone().unwrap_or_default(),
        namespace: meta.namespace.clone(),
        uid: meta.uid.clone().unwrap_or_default(),
        resource_version: meta.resource_version.clone().unwrap_or_default(),
        creation_timestamp,
        labels,
    })
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use kube::api::ObjectMeta;

    fn make_obj(name: &str, uid: &str, ns: Option<&str>) -> DynamicObject {
        let mut obj = DynamicObject::new(
            name,
            &ApiResource {
                group: "".into(),
                version: "v1".into(),
                api_version: "v1".into(),
                kind: "Pod".into(),
                plural: "pods".into(),
            },
        );
        obj.metadata = ObjectMeta {
            name: Some(name.to_string()),
            uid: Some(uid.to_string()),
            namespace: ns.map(str::to_string),
            resource_version: Some("42".to_string()),
            ..Default::default()
        };
        obj
    }

    #[test]
    fn flatten_extracts_metadata() {
        let obj = make_obj("my-pod", "uid-123", Some("default"));
        let wo = flatten_test(&obj).unwrap();
        assert_eq!(wo.name, "my-pod");
        assert_eq!(wo.uid, "uid-123");
        assert_eq!(wo.namespace, Some("default".to_string()));
        assert_eq!(wo.resource_version, "42");
    }

    #[test]
    fn flatten_cluster_scoped_has_no_namespace() {
        let obj = make_obj("my-node", "uid-456", None);
        let wo = flatten_test(&obj).unwrap();
        assert!(wo.namespace.is_none());
    }

    #[test]
    fn flatten_labels_extracted() {
        let mut obj = make_obj("labeled", "uid-789", Some("ns"));
        obj.metadata.labels = Some([("app".to_string(), "web".to_string())].into_iter().collect());
        let wo = flatten_test(&obj).unwrap();
        assert!(wo.labels.contains(&("app".to_string(), "web".to_string())));
    }

    #[test]
    fn flatten_missing_name_becomes_empty() {
        let mut obj = make_obj("x", "uid-0", None);
        obj.metadata.name = None;
        let wo = flatten_test(&obj).unwrap();
        assert_eq!(wo.name, "");
    }

    #[test]
    fn flatten_raw_json_is_valid() {
        let obj = make_obj("json-test", "uid-j", Some("default"));
        let wo = flatten_test(&obj).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&wo.raw_json).unwrap();
        assert_eq!(parsed["metadata"]["name"], "json-test");
    }

    #[test]
    fn watch_object_roundtrip_serde() {
        let wo = WatchObject {
            raw_json: r#"{"kind":"Pod"}"#.to_string(),
            name: "pod-1".to_string(),
            namespace: Some("default".to_string()),
            uid: "uid-1".to_string(),
            resource_version: "1".to_string(),
            creation_timestamp: Some("2026-01-01T00:00:00Z".to_string()),
            labels: vec![("env".to_string(), "prod".to_string())],
        };
        let json = serde_json::to_string(&wo).unwrap();
        let back: WatchObject = serde_json::from_str(&json).unwrap();
        assert_eq!(back.uid, wo.uid);
        assert_eq!(back.labels, wo.labels);
    }

    #[test]
    fn watch_error_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<WatchError>();
    }

    #[test]
    fn flatten_no_creation_timestamp_is_none() {
        let mut obj = make_obj("no-ts", "uid-nts", Some("default"));
        obj.metadata.creation_timestamp = None;
        let wo = flatten_test(&obj).unwrap();
        assert!(wo.creation_timestamp.is_none());
    }
}
