//! Shared Tauri managed state — one instance for the app lifetime.

use std::collections::HashMap;
use tokio::sync::{mpsc, Mutex};
use tokio_util::sync::CancellationToken;

use kide_core::connection::ConnectionManager;
use kide_store::cluster_repo::ClusterRepository;

use crate::ipc::events_watcher::EventsWatchId;
use crate::ipc::resource::{ResourceObject, SubscriptionId};
use crate::ipc::terminal::SessionId;

pub struct AppState {
    pub repo: ClusterRepository,
    pub connection: ConnectionManager,
    pub watch_manager: WatchManager,
    pub session_manager: SessionManager,
    pub events_watch_manager: EventsWatchManager,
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

// ── Session manager ───────────────────────────────────────────────────────────

/// A running session's handles: one or more tasks plus optional stdin/resize pipes.
pub struct SessionHandle {
    pub tasks: Vec<tokio::task::JoinHandle<()>>,
    pub stdin: Option<mpsc::Sender<Vec<u8>>>,
    pub resize: Option<mpsc::Sender<(u16, u16)>>,
}

/// Tracks active streaming sessions (log streams, exec, PTY) keyed by SessionId.
pub struct SessionManager {
    sessions: Mutex<HashMap<String, SessionHandle>>,
}

impl SessionManager {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }

    pub async fn insert(&self, id: SessionId, handle: SessionHandle) {
        self.sessions.lock().await.insert(id.0, handle);
    }

    pub async fn remove(&self, id: &SessionId) {
        if let Some(handle) = self.sessions.lock().await.remove(&id.0) {
            for task in handle.tasks {
                task.abort();
            }
        }
    }

    pub async fn write_stdin(&self, id: &SessionId, data: Vec<u8>) -> Result<(), String> {
        let guard = self.sessions.lock().await;
        match guard.get(&id.0) {
            Some(h) => match &h.stdin {
                Some(tx) => tx.send(data).await.map_err(|e| e.to_string()),
                None => Err("session has no stdin".into()),
            },
            None => Err(format!("session not found: {}", id.0)),
        }
    }

    pub async fn send_resize(&self, id: &SessionId, cols: u16, rows: u16) -> Result<(), String> {
        let guard = self.sessions.lock().await;
        match guard.get(&id.0) {
            Some(h) => match &h.resize {
                Some(tx) => tx.send((cols, rows)).await.map_err(|e| e.to_string()),
                None => Ok(()),
            },
            None => Err(format!("session not found: {}", id.0)),
        }
    }
}

// ── Events watch manager ──────────────────────────────────────────────────────

pub struct EventsWatchManager {
    tasks: Mutex<HashMap<String, (tokio::task::JoinHandle<()>, CancellationToken)>>,
}

impl EventsWatchManager {
    pub fn new() -> Self {
        Self {
            tasks: Mutex::new(HashMap::new()),
        }
    }

    pub async fn insert(&self, id: EventsWatchId, cancel: CancellationToken, handle: tokio::task::JoinHandle<()>) {
        self.tasks.lock().await.insert(id.0, (handle, cancel));
    }

    pub async fn remove(&self, id: &EventsWatchId) {
        if let Some((handle, cancel)) = self.tasks.lock().await.remove(&id.0) {
            cancel.cancel();
            handle.abort();
        }
    }
}
