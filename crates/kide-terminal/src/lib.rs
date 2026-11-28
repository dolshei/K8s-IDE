//! Local PTY and pod exec utilities.

pub mod exec;
pub mod mock;
pub mod pty;
pub mod session;

pub use session::{SessionError, SessionId};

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
