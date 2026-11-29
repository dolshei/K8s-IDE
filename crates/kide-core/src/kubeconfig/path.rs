//! Normalises kubeconfig paths typed or pasted by the user, and stores
//! kubeconfig text pasted into the app as a managed file.

use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

use super::parser::KubeconfigError;

/// Normalises a kubeconfig path entered by the user.
///
/// - trims whitespace and one pair of surrounding quotes (`"…"` or `'…'`,
///   as produced by Windows "Copy as path"),
/// - expands a leading `~` to the home directory,
/// - expands `$VAR`, `${VAR}` and `%VAR%` environment variables
///   (unknown variables are left untouched).
pub fn normalize_input_path(input: &str) -> PathBuf {
    normalize_with(input, dirs::home_dir().as_deref(), |k| std::env::var(k).ok())
}

fn normalize_with(input: &str, home: Option<&Path>, lookup: impl Fn(&str) -> Option<String>) -> PathBuf {
    let trimmed = strip_quotes(input.trim());
    let expanded = expand_env(trimmed, &lookup);
    expand_tilde(&expanded, home)
}

fn strip_quotes(s: &str) -> &str {
    for q in ['"', '\''] {
        if s.len() >= 2 && s.starts_with(q) && s.ends_with(q) {
            return s[1..s.len() - 1].trim();
        }
    }
    s
}

fn expand_tilde(s: &str, home: Option<&Path>) -> PathBuf {
    let Some(home) = home else {
        return PathBuf::from(s);
    };
    if s == "~" {
        return home.to_path_buf();
    }
    if let Some(rest) = s.strip_prefix("~/").or_else(|| s.strip_prefix("~\\")) {
        return home.join(rest);
    }
    PathBuf::from(s)
}

fn is_var_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
}

fn expand_env(s: &str, lookup: &impl Fn(&str) -> Option<String>) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(pos) = rest.find(['$', '%']) {
        out.push_str(&rest[..pos]);
        let tail = &rest[pos..];
        let (name, consumed) = if let Some(after) = tail.strip_prefix("${") {
            match after.find('}') {
                Some(end) => (&after[..end], end + 3),
                None => ("", 0),
            }
        } else if let Some(after) = tail.strip_prefix('$') {
            let end = after.find(|c: char| !is_var_char(c)).unwrap_or(after.len());
            (&after[..end], end + 1)
        } else {
            // '%VAR%'
            let after = &tail[1..];
            match after.find('%') {
                Some(end) if end > 0 && after[..end].chars().all(is_var_char) => (&after[..end], end + 2),
                _ => ("", 0),
            }
        };
        match (consumed, lookup(name)) {
            (n, Some(val)) if n > 0 && !name.is_empty() => {
                out.push_str(&val);
                rest = &tail[n..];
            }
            _ => {
                // Not a variable (or unknown): keep the marker character literally.
                out.push_str(&tail[..1]);
                rest = &tail[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

/// Writes kubeconfig text pasted into the app to `dir` so that it can be
/// connected later like any other kubeconfig file.
///
/// The file name is derived from the content hash, so pasting the same text
/// twice reuses the same file. On Unix the file is created with mode 0600.
pub fn store_inline_kubeconfig(yaml: &str, dir: &Path) -> Result<PathBuf, KubeconfigError> {
    let io_err = |path: &Path, source: std::io::Error| KubeconfigError::Io {
        path: path.to_owned(),
        source,
    };
    std::fs::create_dir_all(dir).map_err(|e| io_err(dir, e))?;

    let digest = hex::encode(Sha256::digest(yaml.as_bytes()));
    let path = dir.join(format!("inline-{}.yaml", &digest[..16]));

    write_private(&path, yaml.as_bytes()).map_err(|e| io_err(&path, e))?;
    Ok(path)
}

#[cfg(unix)]
fn write_private(path: &Path, data: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)?;
    f.write_all(data)?;
    // Tighten permissions even if the file already existed with a wider mode.
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))
}

#[cfg(not(unix))]
fn write_private(path: &Path, data: &[u8]) -> std::io::Result<()> {
    std::fs::write(path, data)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn norm(input: &str) -> PathBuf {
        let env: HashMap<&str, &str> = [
            ("HOME", "/home/hong"),
            ("USERPROFILE", r"C:\Users\hong"),
            ("KUBE_DIR", "/k"),
        ]
        .into_iter()
        .collect();
        normalize_with(input, Some(Path::new("/home/hong")), |k| {
            env.get(k).map(|v| v.to_string())
        })
    }

    #[test]
    fn plain_absolute_path_is_unchanged() {
        assert_eq!(norm("/etc/kube/config"), PathBuf::from("/etc/kube/config"));
    }

    #[test]
    fn trims_whitespace() {
        assert_eq!(norm("  /a/b.yaml \n"), PathBuf::from("/a/b.yaml"));
    }

    #[test]
    fn strips_double_quotes() {
        assert_eq!(
            norm(r#""C:\Users\hong\.kube\config""#),
            PathBuf::from(r"C:\Users\hong\.kube\config")
        );
    }

    #[test]
    fn strips_single_quotes() {
        assert_eq!(norm("'/a/b c.yaml'"), PathBuf::from("/a/b c.yaml"));
    }

    #[test]
    fn expands_tilde_slash() {
        assert_eq!(norm("~/.kube/config"), Path::new("/home/hong").join(".kube/config"));
    }

    #[test]
    fn expands_tilde_backslash() {
        assert_eq!(norm(r"~\.kube\config"), Path::new("/home/hong").join(r".kube\config"));
    }

    #[test]
    fn expands_bare_tilde() {
        assert_eq!(norm("~"), PathBuf::from("/home/hong"));
    }

    #[test]
    fn does_not_expand_tilde_user() {
        assert_eq!(norm("~other/config"), PathBuf::from("~other/config"));
    }

    #[test]
    fn expands_dollar_var() {
        assert_eq!(norm("$HOME/.kube/config"), PathBuf::from("/home/hong/.kube/config"));
    }

    #[test]
    fn expands_braced_var() {
        assert_eq!(norm("${KUBE_DIR}/prod.yaml"), PathBuf::from("/k/prod.yaml"));
    }

    #[test]
    fn expands_percent_var() {
        assert_eq!(
            norm(r"%USERPROFILE%\.kube\config"),
            PathBuf::from(r"C:\Users\hong\.kube\config")
        );
    }

    #[test]
    fn keeps_unknown_vars_and_lone_markers() {
        assert_eq!(norm("/a/$NOPE/b%c/100%"), PathBuf::from("/a/$NOPE/b%c/100%"));
    }

    #[test]
    fn store_inline_writes_file_and_is_stable() {
        let dir = tempfile::tempdir().unwrap();
        let yaml = "apiVersion: v1\nkind: Config\n";
        let p1 = store_inline_kubeconfig(yaml, dir.path()).unwrap();
        let p2 = store_inline_kubeconfig(yaml, dir.path()).unwrap();
        assert_eq!(p1, p2);
        assert_eq!(std::fs::read_to_string(&p1).unwrap(), yaml);
        assert!(p1.file_name().unwrap().to_string_lossy().starts_with("inline-"));
    }

    #[cfg(unix)]
    #[test]
    fn store_inline_is_private_on_unix() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let p = store_inline_kubeconfig("kind: Config\n", dir.path()).unwrap();
        let mode = std::fs::metadata(&p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
    }

    #[test]
    fn store_inline_differs_by_content() {
        let dir = tempfile::tempdir().unwrap();
        let a = store_inline_kubeconfig("a: 1\n", dir.path()).unwrap();
        let b = store_inline_kubeconfig("b: 2\n", dir.path()).unwrap();
        assert_ne!(a, b);
    }
}
