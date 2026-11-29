//! Core cluster connectivity and resource management. No Tauri dependency.

pub mod auth;
pub mod cluster;
pub mod connection;
pub mod crash_report;
pub mod discovery;
pub mod events;
pub mod helm;
pub mod kubeconfig;
pub mod logs;
pub mod mutate;
pub mod pods;
pub mod portforward;
pub mod watch;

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
