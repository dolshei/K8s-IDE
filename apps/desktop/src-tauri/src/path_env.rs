//! PATH repair for GUI launches.
//!
//! On macOS an app started from Finder/Dock inherits launchd's minimal PATH
//! (`/usr/bin:/bin:/usr/sbin:/sbin`), so kubeconfig exec plugins
//! (`kubelogin`, …) and the `helm` binary installed under `/usr/local/bin`
//! or `/opt/homebrew/bin` cannot be found. At start-up we ask the user's
//! login shell for its PATH (with a short timeout) and also append the
//! usual install directories that exist on disk.

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const SHELL_TIMEOUT: Duration = Duration::from_secs(3);
const MARKER: &str = "__KIDE_PATH__";

/// Extend the process PATH. Must be called before any other thread starts.
pub fn repair() {
    if !cfg!(unix) {
        return;
    }
    let current = std::env::var_os("PATH").unwrap_or_default();
    let current: Vec<PathBuf> = std::env::split_paths(&current).collect();

    // Only macOS GUI launches lose the shell PATH; elsewhere skip the shell round-trip.
    let shell_paths = if cfg!(target_os = "macos") {
        login_shell_path().unwrap_or_default()
    } else {
        Vec::new()
    };
    let home = dirs::home_dir();
    let extra: Vec<PathBuf> = common_dirs(home.as_deref())
        .into_iter()
        .filter(|p| p.is_dir())
        .collect();

    let merged = merge_paths(&current, &shell_paths, &extra);
    if merged != current {
        match std::env::join_paths(&merged) {
            Ok(joined) => {
                // Single-threaded at this point (called first thing in `run`).
                std::env::set_var("PATH", &joined);
                tracing::debug!(path = ?joined, "extended PATH for GUI launch");
            }
            Err(e) => tracing::warn!("could not build PATH: {e}"),
        }
    }
}

/// Order: login-shell entries, then the current entries, then common dirs.
/// Duplicates and empty entries are removed, first occurrence wins.
fn merge_paths(current: &[PathBuf], shell: &[PathBuf], extra: &[PathBuf]) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    for p in shell.iter().chain(current).chain(extra) {
        if !p.as_os_str().is_empty() && !out.contains(p) {
            out.push(p.clone());
        }
    }
    out
}

fn common_dirs(home: Option<&Path>) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = [
        "/opt/homebrew/bin",
        "/opt/homebrew/sbin",
        "/usr/local/bin",
        "/usr/local/sbin",
        "/opt/local/bin",
    ]
    .iter()
    .map(PathBuf::from)
    .collect();
    if let Some(h) = home {
        dirs.push(h.join(".local/bin"));
        dirs.push(h.join("bin"));
        dirs.push(h.join(".krew/bin"));
    }
    dirs
}

/// Ask `$SHELL -l` for its PATH. Returns `None` on any failure or timeout.
fn login_shell_path() -> Option<Vec<PathBuf>> {
    use std::process::{Command, Stdio};

    let shell = std::env::var("SHELL").ok().filter(|s| !s.is_empty())?;
    let mut child = Command::new(shell)
        .arg("-l")
        .arg("-c")
        .arg(format!("printf '%s' \"{MARKER}$PATH{MARKER}\""))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;

    let deadline = Instant::now() + SHELL_TIMEOUT;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(25)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                tracing::debug!("login shell PATH lookup timed out");
                return None;
            }
        }
    }
    let output = child.wait_with_output().ok()?;
    parse_marked_path(&String::from_utf8_lossy(&output.stdout))
}

fn parse_marked_path(stdout: &str) -> Option<Vec<PathBuf>> {
    let start = stdout.find(MARKER)? + MARKER.len();
    let len = stdout[start..].find(MARKER)?;
    let raw = &stdout[start..start + len];
    if raw.is_empty() {
        return None;
    }
    Some(std::env::split_paths(raw).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pb(v: &[&str]) -> Vec<PathBuf> {
        v.iter().map(PathBuf::from).collect()
    }

    #[test]
    fn merge_puts_shell_first_and_dedupes() {
        let merged = merge_paths(
            &pb(&["/usr/bin", "/bin"]),
            &pb(&["/opt/homebrew/bin", "/usr/bin"]),
            &pb(&["/usr/local/bin", "/bin"]),
        );
        assert_eq!(merged, pb(&["/opt/homebrew/bin", "/usr/bin", "/bin", "/usr/local/bin"]));
    }

    #[test]
    fn merge_skips_empty_entries() {
        let merged = merge_paths(&pb(&["", "/usr/bin"]), &[], &[]);
        assert_eq!(merged, pb(&["/usr/bin"]));
    }

    #[test]
    fn parse_ignores_shell_banner_noise() {
        let out = "Welcome!\n__KIDE_PATH__/a:/b__KIDE_PATH__";
        if cfg!(windows) {
            return; // split_paths uses ';' on Windows
        }
        assert_eq!(parse_marked_path(out), Some(pb(&["/a", "/b"])));
    }

    #[test]
    fn parse_returns_none_without_markers() {
        assert_eq!(parse_marked_path("no markers"), None);
        assert_eq!(parse_marked_path("__KIDE_PATH____KIDE_PATH__"), None);
    }

    #[test]
    fn common_dirs_include_home_bins() {
        let dirs = common_dirs(Some(Path::new("/home/u")));
        assert!(dirs.contains(&PathBuf::from("/home/u/.krew/bin")));
        assert!(dirs.contains(&PathBuf::from("/usr/local/bin")));
    }
}
