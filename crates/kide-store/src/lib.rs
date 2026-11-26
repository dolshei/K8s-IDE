//! SQLite-backed persistence and OS keychain integration.

pub mod cluster_repo;
pub mod db;
pub mod secrets;

pub use cluster_repo::{ClusterRecord, ClusterRepository, StoreError};
pub use db::open;

pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_is_set() {
        assert!(!version().is_empty());
    }
}
