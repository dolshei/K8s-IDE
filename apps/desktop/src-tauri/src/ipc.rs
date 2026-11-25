use tauri_specta::{collect_commands, Builder};

pub fn builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![
        crate::commands::system::ping,
        crate::commands::system::get_app_info,
        crate::commands::cluster::list_pods,
    ])
}
