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
