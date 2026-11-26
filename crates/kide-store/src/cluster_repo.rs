//! Cluster metadata persistence: CRUD over the `clusters` SQLite table.

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use std::path::PathBuf;
use thiserror::Error;

/// Auth kind stored as a JSON discriminated union to stay in sync with the IPC contract.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(tag = "type")]
pub enum AuthKind {
    Certificate,
    Token,
    Exec {
        plugin: String,
    },
    Oidc,
    #[default]
    Unknown,
}

/// A cluster record as stored in SQLite.
#[derive(Debug, Clone)]
pub struct ClusterRecord {
    pub id: String,
    pub name: String,
    pub server: String,
    pub auth_kind: AuthKind,
    pub color: Option<String>,
    pub favorite: bool,
    pub kubeconfig_path: String,
    pub context_name: String,
}

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("SQLite error: {0}")]
    Sqlx(#[from] sqlx::Error),
    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("I/O error on '{path}': {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("migration error: {0}")]
    Migration(String),
    #[error("invalid database path: {0}")]
    InvalidPath(PathBuf),
}

/// Repository for cluster metadata.
#[derive(Debug, Clone)]
pub struct ClusterRepository {
    pool: SqlitePool,
}

impl ClusterRepository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    /// Insert or replace a cluster record.
    pub async fn upsert(&self, record: &ClusterRecord) -> Result<(), StoreError> {
        let auth_kind_json = serde_json::to_string(&record.auth_kind)?;
        let favorite: i64 = record.favorite as i64;

        sqlx::query(
            r#"
            INSERT INTO clusters
                (id, name, server, auth_kind_json, color, favorite, kubeconfig_path, context_name, updated_at)
            VALUES
                (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
                name             = excluded.name,
                server           = excluded.server,
                auth_kind_json   = excluded.auth_kind_json,
                color            = excluded.color,
                favorite         = excluded.favorite,
                kubeconfig_path  = excluded.kubeconfig_path,
                context_name     = excluded.context_name,
                updated_at       = excluded.updated_at
            "#,
        )
        .bind(&record.id)
        .bind(&record.name)
        .bind(&record.server)
        .bind(&auth_kind_json)
        .bind(&record.color)
        .bind(favorite)
        .bind(&record.kubeconfig_path)
        .bind(&record.context_name)
        .execute(&self.pool)
        .await?;

        Ok(())
    }

    /// Retrieve a single cluster by id. Returns `None` if not found.
    pub async fn get(&self, id: &str) -> Result<Option<ClusterRecord>, StoreError> {
        let row = sqlx::query(
            "SELECT id, name, server, auth_kind_json, color, favorite, kubeconfig_path, context_name \
             FROM clusters WHERE id = ?1",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;

        row.map(|r| row_to_record(&r)).transpose()
    }

    /// List all clusters ordered by name.
    pub async fn list(&self) -> Result<Vec<ClusterRecord>, StoreError> {
        let rows = sqlx::query(
            "SELECT id, name, server, auth_kind_json, color, favorite, kubeconfig_path, context_name \
             FROM clusters ORDER BY name",
        )
        .fetch_all(&self.pool)
        .await?;

        rows.iter().map(row_to_record).collect()
    }

    /// Delete a cluster by id. Returns `true` if a row was removed.
    pub async fn delete(&self, id: &str) -> Result<bool, StoreError> {
        let result = sqlx::query("DELETE FROM clusters WHERE id = ?1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(result.rows_affected() > 0)
    }

    /// Update only the user-editable preferences for a cluster.
    pub async fn update_preferences(&self, id: &str, color: Option<&str>, favorite: bool) -> Result<bool, StoreError> {
        let result =
            sqlx::query("UPDATE clusters SET color = ?2, favorite = ?3, updated_at = datetime('now') WHERE id = ?1")
                .bind(id)
                .bind(color)
                .bind(favorite as i64)
                .execute(&self.pool)
                .await?;
        Ok(result.rows_affected() > 0)
    }
}

fn row_to_record(r: &sqlx::sqlite::SqliteRow) -> Result<ClusterRecord, StoreError> {
    let auth_kind: AuthKind = serde_json::from_str(r.get("auth_kind_json"))?;
    let favorite: i64 = r.get("favorite");
    Ok(ClusterRecord {
        id: r.get("id"),
        name: r.get("name"),
        server: r.get("server"),
        auth_kind,
        color: r.get("color"),
        favorite: favorite != 0,
        kubeconfig_path: r.get("kubeconfig_path"),
        context_name: r.get("context_name"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open;

    async fn test_repo() -> (ClusterRepository, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.db");
        let pool = open(&path).await.unwrap();
        (ClusterRepository::new(pool), dir)
    }

    fn sample(id: &str) -> ClusterRecord {
        ClusterRecord {
            id: id.to_owned(),
            name: format!("cluster-{id}"),
            server: format!("https://{id}.k8s.example.com:6443"),
            auth_kind: AuthKind::Certificate,
            color: Some("#4a90e2".to_owned()),
            favorite: false,
            kubeconfig_path: "~/.kube/config".to_owned(),
            context_name: id.to_owned(),
        }
    }

    #[tokio::test]
    async fn upsert_and_get() {
        let (repo, _dir) = test_repo().await;
        let rec = sample("abc");
        repo.upsert(&rec).await.unwrap();

        let got = repo.get("abc").await.unwrap().unwrap();
        assert_eq!(got.id, "abc");
        assert_eq!(got.server, rec.server);
        assert_eq!(got.auth_kind, AuthKind::Certificate);
    }

    #[tokio::test]
    async fn get_missing_returns_none() {
        let (repo, _dir) = test_repo().await;
        assert!(repo.get("nonexistent").await.unwrap().is_none());
    }

    #[tokio::test]
    async fn list_ordered_by_name() {
        let (repo, _dir) = test_repo().await;
        repo.upsert(&sample("zzz")).await.unwrap();
        repo.upsert(&sample("aaa")).await.unwrap();
        repo.upsert(&sample("mmm")).await.unwrap();

        let list = repo.list().await.unwrap();
        assert_eq!(list.len(), 3);
        assert_eq!(list[0].id, "aaa");
        assert_eq!(list[1].id, "mmm");
        assert_eq!(list[2].id, "zzz");
    }

    #[tokio::test]
    async fn delete_existing_returns_true() {
        let (repo, _dir) = test_repo().await;
        repo.upsert(&sample("del")).await.unwrap();
        assert!(repo.delete("del").await.unwrap());
        assert!(repo.get("del").await.unwrap().is_none());
    }

    #[tokio::test]
    async fn delete_missing_returns_false() {
        let (repo, _dir) = test_repo().await;
        assert!(!repo.delete("ghost").await.unwrap());
    }

    #[tokio::test]
    async fn upsert_updates_existing() {
        let (repo, _dir) = test_repo().await;
        let mut rec = sample("upd");
        repo.upsert(&rec).await.unwrap();

        rec.name = "updated-name".to_owned();
        rec.favorite = true;
        repo.upsert(&rec).await.unwrap();

        let got = repo.get("upd").await.unwrap().unwrap();
        assert_eq!(got.name, "updated-name");
        assert!(got.favorite);
    }

    #[tokio::test]
    async fn update_preferences() {
        let (repo, _dir) = test_repo().await;
        repo.upsert(&sample("pref")).await.unwrap();
        repo.update_preferences("pref", Some("#ff0000"), true).await.unwrap();

        let got = repo.get("pref").await.unwrap().unwrap();
        assert_eq!(got.color.as_deref(), Some("#ff0000"));
        assert!(got.favorite);
    }

    #[tokio::test]
    async fn auth_kind_exec_roundtrip() {
        let (repo, _dir) = test_repo().await;
        let mut rec = sample("exec");
        rec.auth_kind = AuthKind::Exec {
            plugin: "aws".to_owned(),
        };
        repo.upsert(&rec).await.unwrap();

        let got = repo.get("exec").await.unwrap().unwrap();
        assert_eq!(
            got.auth_kind,
            AuthKind::Exec {
                plugin: "aws".to_owned()
            }
        );
    }

    #[tokio::test]
    async fn empty_list_on_fresh_db() {
        let (repo, _dir) = test_repo().await;
        assert!(repo.list().await.unwrap().is_empty());
    }
}
