//! Crash-marker file: written at startup, deleted on clean exit.
//! On the next run, presence of the file indicates an abnormal exit.
//! No secrets — the file contains only timing and version metadata.

use std::{
    fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

// ── Types ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashMarker {
    /// RFC 3339 timestamp of the session that crashed.
    pub started_at: String,
    /// App version that crashed.
    pub version: String,
    /// OS name + version (no hostname).
    pub os: String,
}

// ── Path helpers ──────────────────────────────────────────────────────────────

/// Returns the path to the crash-marker file inside `data_dir`.
///
/// `data_dir` is the platform-specific application data directory
/// (e.g. `~/.local/share/com.dolshei.k8s-ide`).
pub fn marker_path(data_dir: &Path) -> PathBuf {
    data_dir.join("crash.marker.json")
}

// ── API ───────────────────────────────────────────────────────────────────────

/// Write a crash marker.  Idempotent: overwrites any existing marker.
pub fn write_marker(data_dir: &Path, marker: &CrashMarker) -> std::io::Result<()> {
    if let Some(parent) = marker_path(data_dir).parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(marker)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    fs::write(marker_path(data_dir), json)
}

/// Remove the crash marker.  Called on clean exit.
pub fn clear_marker(data_dir: &Path) -> std::io::Result<()> {
    let path = marker_path(data_dir);
    if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(())
}

/// Read the crash marker if it exists.
pub fn read_marker(data_dir: &Path) -> Option<CrashMarker> {
    let bytes = fs::read(marker_path(data_dir)).ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Returns `true` if a crash marker exists.
pub fn marker_exists(data_dir: &Path) -> bool {
    marker_path(data_dir).exists()
}

// ── Sanitisation ──────────────────────────────────────────────────────────────

/// Strips bearer tokens and long credential-like strings.
/// Used to ensure no credentials leak into the marker.
pub fn sanitise(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.char_indices().peekable();

    while let Some((i, c)) = chars.next() {
        // Look ahead for a "Bearer " prefix followed by a long token.
        if input[i..].to_ascii_lowercase().starts_with("bearer ") {
            out.push_str("Bearer [REDACTED]");
            // skip "bearer " + token characters
            for _ in 0.."bearer ".len() - 1 {
                chars.next();
            }
            // skip the token (non-whitespace characters)
            while chars.peek().is_some_and(|(_, ch)| !ch.is_whitespace()) {
                chars.next();
            }
            continue;
        }

        // A contiguous run of base64/hex chars ≥ 40 characters is likely a credential.
        if c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '-' | '_' | '=') {
            let start = i;
            let mut end = i + c.len_utf8();
            while chars
                .peek()
                .is_some_and(|(_, ch)| ch.is_ascii_alphanumeric() || matches!(ch, '+' | '/' | '-' | '_' | '='))
            {
                let (j, ch) = chars.next().unwrap();
                end = j + ch.len_utf8();
            }
            let token = &input[start..end];
            if token.len() >= 40 {
                out.push_str("[REDACTED]");
            } else {
                out.push_str(token);
            }
            continue;
        }

        out.push(c);
    }
    out
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn sample_marker() -> CrashMarker {
        CrashMarker {
            started_at: "2026-11-29T00:00:00Z".to_owned(),
            version: "0.0.1".to_owned(),
            os: "Linux 6.0".to_owned(),
        }
    }

    #[test]
    fn write_read_clear_roundtrip() {
        let dir = TempDir::new().unwrap();
        let m = sample_marker();

        write_marker(dir.path(), &m).unwrap();
        assert!(marker_exists(dir.path()));

        let got = read_marker(dir.path()).unwrap();
        assert_eq!(got.version, m.version);
        assert_eq!(got.started_at, m.started_at);

        clear_marker(dir.path()).unwrap();
        assert!(!marker_exists(dir.path()));
        assert!(read_marker(dir.path()).is_none());
    }

    #[test]
    fn marker_contains_no_secrets() {
        let dir = TempDir::new().unwrap();
        let m = sample_marker();
        write_marker(dir.path(), &m).unwrap();

        let raw = std::fs::read_to_string(marker_path(dir.path())).unwrap();

        // A real bearer token or kubeconfig credential is base64/hex 40+ chars.
        // The marker must not contain any such string.
        let forbidden_patterns = [
            // common JWT header
            "eyJ",
            // known placeholder secrets in test envs
            "AKIAIOSFODNN7EXAMPLE",
        ];
        for pat in &forbidden_patterns {
            assert!(
                !raw.contains(pat),
                "marker file contains forbidden pattern: {pat}"
            );
        }

        // All fields must be present and non-empty.
        let parsed: serde_json::Value = serde_json::from_str(&raw).unwrap();
        for key in ["startedAt", "version", "os"] {
            let v = parsed[key].as_str().unwrap_or("");
            assert!(!v.is_empty(), "field {key} is empty in crash marker");
        }
    }

    #[test]
    fn sanitise_strips_bearer_token() {
        let input =
            "Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123";
        let out = sanitise(input);
        assert!(!out.contains("eyJ"), "token still present after sanitise: {out}");
        assert!(out.contains("[REDACTED]"), "redacted marker missing: {out}");
    }

    #[test]
    fn sanitise_strips_long_hex() {
        let input = "some_key=0123456789abcdef0123456789abcdef";
        let out = sanitise(input);
        assert!(
            !out.contains("0123456789abcdef0123456789abcdef"),
            "hex token still present: {out}"
        );
    }

    #[test]
    fn sanitise_preserves_normal_text() {
        let input = "K8s IDE crashed at 2026-11-29";
        let out = sanitise(input);
        assert_eq!(out, input, "normal text must not be modified");
    }

    #[test]
    fn crash_report_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<CrashMarker>();
    }

    #[test]
    fn fields_contain_no_hostname() {
        let dir = TempDir::new().unwrap();
        let marker = sample_marker();
        write_marker(dir.path(), &marker).unwrap();
        let raw = std::fs::read_to_string(marker_path(dir.path())).unwrap();

        // "os" field must not contain a hostname (must not contain '.local' or user-visible host)
        let parsed: serde_json::Value = serde_json::from_str(&raw).unwrap();
        let os_field = parsed["os"].as_str().unwrap_or("");
        // Hostname would typically be a string like "hostname.local" or "DESKTOP-ABC123"
        // We only store OS name + version, never the machine name.
        assert!(
            !os_field.contains(".local") && !os_field.contains("DESKTOP-"),
            "os field appears to contain a hostname: {os_field}"
        );
    }
}
