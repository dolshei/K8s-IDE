pub mod cluster;
pub mod crash;
pub mod events_watcher;
pub mod helm;
pub mod mutate;
pub mod portforward;
pub mod resource;
pub mod terminal;
pub mod updater;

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
            portforward::start_port_forward,
            portforward::stop_port_forward,
            portforward::list_port_forwards,
            events_watcher::watch_k8s_events,
            events_watcher::stop_events_watch,
            helm::helm_list,
            helm::helm_install,
            helm::helm_uninstall,
            helm::helm_upgrade,
            crash::crash_report_check,
            crash::crash_report_clear,
            updater::update_check,
            updater::update_install,
        ])
        .events(collect_events![
            cluster::ClusterStatusChanged,
            resource::ResourceEvent,
            portforward::PortForwardStatusChanged,
        ])
}
