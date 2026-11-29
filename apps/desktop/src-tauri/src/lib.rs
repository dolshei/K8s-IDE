pub mod commands;
mod ipc;
mod path_env;
mod state;

use ipc::cluster::{ClusterId, ClusterStatusChanged, ConnectionStatus};
use kide_core::connection::ConnectionStatus as CoreStatus;
use kide_core::crash_report::{self, CrashMarker};
use state::AppState;
use tauri::{Emitter, Manager};
use tauri_specta::Event;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Must run before any thread is spawned (it updates PATH).
    path_env::repair();

    let ipc = ipc::builder();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(ipc.invoke_handler())
        .setup(move |app| {
            ipc.mount_events(app);

            // Write a crash marker so we can detect abnormal exits on next launch.
            if let Ok(data_dir) = app.path().app_data_dir() {
                let secs = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_secs();
                let marker = CrashMarker {
                    started_at: secs.to_string(),
                    version: env!("CARGO_PKG_VERSION").to_owned(),
                    os: format!("{}/{}", std::env::consts::OS, std::env::consts::ARCH),
                };
                if let Err(e) = crash_report::write_marker(&data_dir, &marker) {
                    tracing::warn!("failed to write crash marker: {e}");
                }
            }

            // Initialise DB and connection manager synchronously.
            let app_state = tauri::async_runtime::block_on(async {
                let db_path = kide_store::db::default_db_path();
                let pool = kide_store::db::open(&db_path).await?;
                let repo = kide_store::cluster_repo::ClusterRepository::new(pool);
                Ok::<AppState, kide_store::cluster_repo::StoreError>(AppState {
                    repo,
                    connection: kide_core::connection::ConnectionManager::new(),
                    watch_manager: state::WatchManager::new(),
                    session_manager: state::SessionManager::new(),
                    portforward_manager: state::PortForwardManager::new(),
                    events_watch_manager: state::EventsWatchManager::new(),
                })
            })?;

            // Pick up kubeconfigs from KUBECONFIG / ~/.kube/config before the UI lists clusters.
            tauri::async_runtime::block_on(ipc::cluster::auto_import_discovered(&app_state.repo));

            // Relay connection-manager status events to the frontend.
            let mut rx = app_state.connection.subscribe();
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    match rx.recv().await {
                        Ok(event) => {
                            let status = match event.status {
                                CoreStatus::Disconnected => ConnectionStatus::Disconnected,
                                CoreStatus::Connecting => ConnectionStatus::Connecting,
                                CoreStatus::Connected { version } => ConnectionStatus::Connected { version },
                                CoreStatus::Error { code, message } => ConnectionStatus::Error { code, message },
                            };
                            let payload = ClusterStatusChanged {
                                id: ClusterId(event.cluster_id.0),
                                status,
                            };
                            if let Err(e) = handle.emit(ClusterStatusChanged::NAME, &payload) {
                                tracing::warn!("failed to emit cluster-status-changed: {e}");
                            }
                        }
                        Err(tokio::sync::broadcast::error::RecvError::Lagged(n)) => {
                            tracing::warn!("status event receiver lagged by {n}");
                        }
                        Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                    }
                }
            });

            app.manage(app_state);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            // Clean shutdown: remove crash marker so it isn't reported next launch.
            if let Ok(data_dir) = app_handle.path().app_data_dir() {
                if let Err(e) = crash_report::clear_marker(&data_dir) {
                    tracing::warn!("failed to clear crash marker on exit: {e}");
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use specta_typescript::Typescript;

    #[test]
    fn export_bindings() {
        super::ipc::builder()
            .export(
                Typescript::default().header("// @ts-nocheck\n// Generated by tauri-specta — do not edit manually"),
                "../../../packages/bindings/src/bindings.ts",
            )
            .expect("Failed to export bindings");
    }
}
