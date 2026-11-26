//! Database connection pool initialisation.

use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqlitePoolOptions};
use std::path::PathBuf;
use std::str::FromStr;

use crate::StoreError;

/// Returns the platform-specific path for the application database.
///
/// Falls back to the current directory if `dirs::data_dir()` is unavailable.
pub fn default_db_path() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("kide")
        .join("kide.db")
}

/// Opens (and migrates) the SQLite database at `path`, creating parent
/// directories as needed.
pub async fn open(path: &std::path::Path) -> Result<SqlitePool, StoreError> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|source| StoreError::Io {
            path: parent.to_owned(),
            source,
        })?;
    }

    let url = format!(
        "sqlite://{}",
        path.to_str().ok_or_else(|| StoreError::InvalidPath(path.to_owned()))?
    );

    let options = SqliteConnectOptions::from_str(&url)
        .map_err(StoreError::Sqlx)?
        .create_if_missing(true);

    let pool = SqlitePoolOptions::new()
        .max_connections(4)
        .connect_with(options)
        .await
        .map_err(StoreError::Sqlx)?;

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .map_err(|e| StoreError::Migration(e.to_string()))?;

    Ok(pool)
}
