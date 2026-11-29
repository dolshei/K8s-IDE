//! Kubernetes event streaming.

use futures::StreamExt;
use k8s_openapi::api::core::v1::Event;
use kube::{runtime::watcher, Api, Client};
use serde_json::Value;
use tokio_util::sync::CancellationToken;

/// A single Kubernetes event, extracted from the raw API object.
pub struct K8sEventItem {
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

/// Watch Kubernetes events, calling `on_batch` for each received event.
///
/// Returns when `cancel` is signalled or the watcher stream ends.
/// Transient watcher errors are logged and ignored — the kube runtime reconnects.
pub async fn stream_events<F>(client: Client, namespace: Option<String>, cancel: CancellationToken, mut on_batch: F)
where
    F: FnMut(Vec<K8sEventItem>) + Send,
{
    let api: Api<Event> = match namespace.as_deref() {
        Some(ns) => Api::namespaced(client, ns),
        None => Api::all(client),
    };

    let stream = watcher(api, watcher::Config::default());
    tokio::pin!(stream);

    loop {
        tokio::select! {
            _ = cancel.cancelled() => break,
            item = stream.next() => {
                match item {
                    None => break,
                    Some(Err(e)) => {
                        tracing::debug!(error = %e, "k8s events watcher error");
                    }
                    Some(Ok(watcher::Event::Apply(ev) | watcher::Event::InitApply(ev))) => {
                        if let Some(item) = extract_event(&ev) {
                            on_batch(vec![item]);
                        }
                    }
                    Some(Ok(_)) => {}
                }
            }
        }
    }
}

fn extract_event(ev: &Event) -> Option<K8sEventItem> {
    let meta = &ev.metadata;
    let obj = &ev.involved_object;

    let time_str = |t: &k8s_openapi::apimachinery::pkg::apis::meta::v1::Time| {
        serde_json::to_value(t)
            .ok()
            .and_then(|v: Value| v.as_str().map(str::to_string))
    };

    Some(K8sEventItem {
        namespace: meta.namespace.clone().unwrap_or_default(),
        name: meta.name.clone().unwrap_or_default(),
        reason: ev.reason.clone().unwrap_or_default(),
        message: ev.message.clone().unwrap_or_default(),
        kind: obj.kind.clone().unwrap_or_default(),
        involved_object: obj.name.clone().unwrap_or_default(),
        event_type: ev.type_.clone().unwrap_or_default(),
        count: ev.count.map(|c| c as u32).unwrap_or(1),
        first_time: ev.first_timestamp.as_ref().and_then(time_str),
        last_time: ev.last_timestamp.as_ref().and_then(time_str),
    })
}
