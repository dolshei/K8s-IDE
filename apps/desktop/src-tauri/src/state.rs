//! Shared Tauri managed state — one instance for the app lifetime.

use std::collections::HashMap;
use tokio::sync::Mutex;

use kide_core::connection::ConnectionManager;
use kide_store::cluster_repo::ClusterRepository;

use crate::ipc::resource::{ResourceObject, SubscriptionId};

pub struct AppState {
    pub repo: ClusterRepository,
    pub connection: ConnectionManager,
    pub watch_manager: WatchManager,
}

// ── Watch manager ─────────────────────────────────────────────────────────────

/// Tracks active watch tasks keyed by subscription id.
pub struct WatchManager {
    tasks: Mutex<HashMap<String, tokio::task::JoinHandle<()>>>,
    /// Flat cache: uid → ResourceObject, shared across all subscriptions.
    cache: Mutex<HashMap<String, ResourceObject>>,
}

impl WatchManager {
    pub fn new() -> Self {
        Self {
            tasks: Mutex::new(HashMap::new()),
            cache: Mutex::new(HashMap::new()),
        }
    }

    pub async fn insert(&self, sub_id: SubscriptionId, handle: tokio::task::JoinHandle<()>) {
        self.tasks.lock().await.insert(sub_id.0, handle);
    }

    pub async fn remove(&self, sub_id: &SubscriptionId) {
        if let Some(handle) = self.tasks.lock().await.remove(&sub_id.0) {
            handle.abort();
        }
    }

    pub async fn get_object(&self, uid: &str) -> Option<ResourceObject> {
        self.cache.lock().await.get(uid).cloned()
    }
}
