//! Shared Tauri managed state — one instance for the app lifetime.

use kide_core::connection::ConnectionManager;
use kide_store::cluster_repo::ClusterRepository;

pub struct AppState {
    pub repo: ClusterRepository,
    pub connection: ConnectionManager,
}
