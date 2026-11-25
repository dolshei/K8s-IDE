use specta::Type;

#[derive(Debug, serde::Serialize, serde::Deserialize, Type)]
pub struct AppInfo {
    pub version: String,
    pub name: String,
}

#[tauri::command]
#[specta::specta]
pub fn ping() -> String {
    "pong".to_string()
}

#[tauri::command]
#[specta::specta]
pub fn get_app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        name: env!("CARGO_PKG_NAME").to_string(),
    }
}
