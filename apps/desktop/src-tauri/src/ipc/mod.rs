pub mod cluster;
pub mod mutate;
pub mod resource;
pub mod terminal;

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
            resource::list_kinds,
            resource::get_resource,
            resource::subscribe_resource_list,
            resource::unsubscribe_resource_list,
            resource::can_i,
            mutate::preview_apply,
            mutate::apply_resource,
            mutate::delete_resources,
            mutate::scale_resource,
            mutate::restart_resource,
            mutate::cordon_node,
            mutate::uncordon_node,
            terminal::stream_logs,
            terminal::stop_stream,
            terminal::open_exec,
            terminal::open_local_shell,
            terminal::write_stdin,
            terminal::resize_session,
            terminal::close_session,
        ])
        .events(collect_events![cluster::ClusterStatusChanged, resource::ResourceEvent,])
}
