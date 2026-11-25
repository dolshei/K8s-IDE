pub mod cluster;

use tauri_specta::{collect_commands, collect_events, Builder};

pub fn builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            crate::commands::system::ping,
            crate::commands::system::get_app_info,
            crate::commands::cluster::list_pods,
            cluster::list_clusters,
            cluster::import_kubeconfig,
            cluster::remove_cluster,
            cluster::connect,
            cluster::disconnect,
            cluster::update_cluster_meta,
        ])
        .events(collect_events![cluster::ClusterStatusChanged])
}
