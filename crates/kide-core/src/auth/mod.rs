//! Auth-kind detection from kubeconfig user entries.

use kube::config::{AuthInfo, Kubeconfig};
use serde::{Deserialize, Serialize};

/// Authentication kind detected from a kubeconfig user entry.
///
/// Variants match `kide_store::cluster_repo::AuthKind` so the Tauri IPC layer
/// can convert between the two without additional mapping.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(tag = "type")]
pub enum AuthKind {
    /// mTLS client certificate (client-certificate or client-certificate-data).
    Certificate,
    /// Static bearer token (token) or token file (tokenFile).
    Token,
    /// Exec-based credential plugin (e.g. aws-iam-authenticator, kubelogin).
    Exec {
        /// The executable name from `exec.command`.
        plugin: String,
    },
    /// OIDC auth-provider (auth-provider.name == "oidc").
    Oidc,
    /// None of the above could be determined.
    #[default]
    Unknown,
}

/// Detect the auth kind from a parsed [`AuthInfo`].
///
/// Priority: exec > oidc auth-provider > token/token_file > client certificate.
/// Exec takes the highest priority because exec plugins may carry client certs
/// for mTLS alongside the credential exchange.
pub fn detect_auth_kind(info: &AuthInfo) -> AuthKind {
    if let Some(exec) = &info.exec {
        let plugin = exec.command.as_deref().unwrap_or("<unknown>").to_owned();
        return AuthKind::Exec { plugin };
    }

    if let Some(provider) = &info.auth_provider {
        if provider.name.eq_ignore_ascii_case("oidc") {
            return AuthKind::Oidc;
        }
    }

    if info.token.is_some() || info.token_file.is_some() {
        return AuthKind::Token;
    }

    if info.client_certificate.is_some() || info.client_certificate_data.is_some() {
        return AuthKind::Certificate;
    }

    AuthKind::Unknown
}

/// Detect the auth kind for a named user in a [`Kubeconfig`].
///
/// Returns [`AuthKind::Unknown`] when the user entry is absent.
pub fn detect_auth_kind_for_user(kubeconfig: &Kubeconfig, user_name: &str) -> AuthKind {
    kubeconfig
        .auth_infos
        .iter()
        .find(|u| u.name == user_name)
        .and_then(|u| u.auth_info.as_ref())
        .map(detect_auth_kind)
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use kube::config::{AuthProviderConfig, ExecConfig, NamedAuthInfo};

    // ── detect_auth_kind ──────────────────────────────────────────────────

    #[test]
    fn certificate_path() {
        let info = AuthInfo {
            client_certificate: Some("/path/to/cert.crt".into()),
            client_key: Some("/path/to/key.key".into()),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Certificate);
    }

    #[test]
    fn certificate_data() {
        let info = AuthInfo {
            client_certificate_data: Some("LS0t...".into()),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Certificate);
    }

    #[test]
    fn token_file() {
        let info = AuthInfo {
            token_file: Some("/var/run/secrets/token".into()),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Token);
    }

    #[test]
    fn exec_with_command() {
        let info = AuthInfo {
            exec: Some(ExecConfig {
                command: Some("aws".into()),
                args: Some(vec!["eks".into(), "get-token".into()]),
                ..Default::default()
            }),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Exec { plugin: "aws".into() });
    }

    #[test]
    fn exec_without_command_uses_placeholder() {
        let info = AuthInfo {
            exec: Some(ExecConfig::default()),
            ..Default::default()
        };
        assert_eq!(
            detect_auth_kind(&info),
            AuthKind::Exec {
                plugin: "<unknown>".into()
            }
        );
    }

    #[test]
    fn oidc_auth_provider() {
        let info = AuthInfo {
            auth_provider: Some(AuthProviderConfig {
                name: "oidc".into(),
                ..Default::default()
            }),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Oidc);
    }

    #[test]
    fn oidc_case_insensitive() {
        let info = AuthInfo {
            auth_provider: Some(AuthProviderConfig {
                name: "OIDC".into(),
                ..Default::default()
            }),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Oidc);
    }

    #[test]
    fn unknown_when_empty() {
        assert_eq!(detect_auth_kind(&AuthInfo::default()), AuthKind::Unknown);
    }

    #[test]
    fn exec_takes_priority_over_cert() {
        let info = AuthInfo {
            exec: Some(ExecConfig {
                command: Some("kubelogin".into()),
                ..Default::default()
            }),
            client_certificate: Some("/cert.crt".into()),
            ..Default::default()
        };
        assert_eq!(
            detect_auth_kind(&info),
            AuthKind::Exec {
                plugin: "kubelogin".into()
            }
        );
    }

    #[test]
    fn token_takes_priority_over_cert() {
        let info = AuthInfo {
            token_file: Some("/var/run/secrets/token".into()),
            client_certificate: Some("/cert.crt".into()),
            ..Default::default()
        };
        assert_eq!(detect_auth_kind(&info), AuthKind::Token);
    }

    // ── detect_auth_kind_for_user ─────────────────────────────────────────

    fn kubeconfig_with_token_user(user_name: &str) -> Kubeconfig {
        Kubeconfig {
            auth_infos: vec![NamedAuthInfo {
                name: user_name.to_owned(),
                auth_info: Some(AuthInfo {
                    token_file: Some("/var/run/secrets/token".into()),
                    ..Default::default()
                }),
                ..Default::default()
            }],
            ..Default::default()
        }
    }

    #[test]
    fn finds_user_by_name() {
        let kc = kubeconfig_with_token_user("alice");
        assert_eq!(detect_auth_kind_for_user(&kc, "alice"), AuthKind::Token);
    }

    #[test]
    fn returns_unknown_for_missing_user() {
        let kc = kubeconfig_with_token_user("alice");
        assert_eq!(detect_auth_kind_for_user(&kc, "bob"), AuthKind::Unknown);
    }

    #[test]
    fn returns_unknown_when_user_has_no_auth_info() {
        let kc = Kubeconfig {
            auth_infos: vec![NamedAuthInfo {
                name: "empty".to_owned(),
                auth_info: None,
                ..Default::default()
            }],
            ..Default::default()
        };
        assert_eq!(detect_auth_kind_for_user(&kc, "empty"), AuthKind::Unknown);
    }
}
