//! OS keychain integration for per-cluster bearer token storage.
//!
//! All operations use the `keyring` crate, which dispatches to the platform
//! native credential store (Keychain on macOS, Credential Manager on Windows,
//! linux-keyutils on Linux).  Tokens are keyed by their cluster ID string so
//! each cluster keeps an independent entry.
//!
//! # Security
//! Token values are never logged (see AGENTS.md).  `thiserror` messages expose
//! only the error variant from the keyring crate, never the secret value.

use thiserror::Error;

const SERVICE: &str = "kide";

#[derive(Debug, Error)]
pub enum SecretsError {
    #[error("keychain error: {0}")]
    Keyring(#[from] keyring::Error),
}

/// Store a bearer token for the given `cluster_id` in the OS keychain.
pub fn store_token(cluster_id: &str, token: &str) -> Result<(), SecretsError> {
    let entry = keyring::Entry::new(SERVICE, cluster_id)?;
    entry.set_password(token)?;
    Ok(())
}

/// Retrieve the bearer token for the given `cluster_id` from the OS keychain.
///
/// Returns `Ok(None)` when no entry exists for this cluster.
pub fn get_token(cluster_id: &str) -> Result<Option<String>, SecretsError> {
    let entry = keyring::Entry::new(SERVICE, cluster_id)?;
    match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(SecretsError::Keyring(e)),
    }
}

/// Delete the bearer token for the given `cluster_id` from the OS keychain.
///
/// Returns `Ok(())` when no entry exists (idempotent).
pub fn delete_token(cluster_id: &str) -> Result<(), SecretsError> {
    let entry = keyring::Entry::new(SERVICE, cluster_id)?;
    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(SecretsError::Keyring(e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;

    static MOCK_INIT: OnceLock<()> = OnceLock::new();

    fn init_mock() {
        MOCK_INIT.get_or_init(|| {
            // keyring::mock uses EntryOnly persistence: each Entry::new() call creates a
            // fresh, empty credential with no shared backing store. Cross-entry round-trips
            // (store via one entry, read via another) are therefore not testable here.
            // These tests cover only the error-handling wrappers we add around the crate.
            keyring::set_default_credential_builder(keyring::mock::default_credential_builder());
        });
    }

    #[test]
    fn store_token_returns_ok() {
        init_mock();
        assert!(store_token("test-cluster-store-ok", "tok").is_ok());
    }

    #[test]
    fn store_token_called_twice_returns_ok() {
        init_mock();
        let id = "test-cluster-store-twice";
        assert!(store_token(id, "first-token").is_ok());
        assert!(store_token(id, "second-token").is_ok());
    }

    #[test]
    fn get_missing_returns_none() {
        init_mock();
        // A fresh mock entry has no password → NoEntry → Ok(None).
        let result = get_token("test-cluster-missing-entry").unwrap();
        assert_eq!(result, None);
    }

    #[test]
    fn delete_nonexistent_is_ok() {
        init_mock();
        // A fresh mock entry has no password → NoEntry → Ok(()).
        let result = delete_token("test-cluster-nonexistent-delete");
        assert!(result.is_ok());
    }
}
