//! Discovers kubeconfig file paths from KUBECONFIG env var and default location.

use std::path::PathBuf;

#[cfg(windows)]
const PATH_SEP: char = ';';
#[cfg(not(windows))]
const PATH_SEP: char = ':';

/// Returns candidate kubeconfig paths. Does NOT filter by existence so callers
/// can decide whether to load, watch, or skip non-existent files.
///
/// Priority: `KUBECONFIG` env var (colon-separated) → `~/.kube/config`.
pub fn discover_paths() -> Vec<PathBuf> {
    if let Ok(val) = std::env::var("KUBECONFIG") {
        val.split(PATH_SEP)
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .collect()
    } else if let Some(home) = dirs::home_dir() {
        vec![home.join(".kube").join("config")]
    } else {
        vec![]
    }
}

/// Like [`discover_paths`], but keeps only paths that point to an existing file.
///
/// Used to auto-import kubeconfigs at app start-up.
pub fn discover_existing() -> Vec<PathBuf> {
    discover_paths().into_iter().filter(|p| p.is_file()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    // Mutex prevents parallel tests from racing on KUBECONFIG.
    static ENV_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn returns_env_paths() {
        let _guard = ENV_LOCK.lock().unwrap();
        let val = format!("/tmp/a.yaml{PATH_SEP}/tmp/b.yaml");
        std::env::set_var("KUBECONFIG", &val);
        let paths = discover_paths();
        std::env::remove_var("KUBECONFIG");

        assert_eq!(paths, vec![PathBuf::from("/tmp/a.yaml"), PathBuf::from("/tmp/b.yaml")]);
    }

    #[test]
    fn skips_empty_segments() {
        let _guard = ENV_LOCK.lock().unwrap();
        let val = format!("{PATH_SEP}/tmp/a.yaml{PATH_SEP}");
        std::env::set_var("KUBECONFIG", &val);
        let paths = discover_paths();
        std::env::remove_var("KUBECONFIG");

        assert_eq!(paths, vec![PathBuf::from("/tmp/a.yaml")]);
    }

    #[test]
    fn single_env_path() {
        let _guard = ENV_LOCK.lock().unwrap();
        std::env::set_var("KUBECONFIG", "/home/user/.kube/prod");
        let paths = discover_paths();
        std::env::remove_var("KUBECONFIG");

        assert_eq!(paths.len(), 1);
        assert_eq!(paths[0], PathBuf::from("/home/user/.kube/prod"));
    }

    #[test]
    fn fallback_to_default_when_no_env() {
        let _guard = ENV_LOCK.lock().unwrap();
        std::env::remove_var("KUBECONFIG");
        let paths = discover_paths();

        // On CI dirs::home_dir() should succeed; we just verify one path is returned.
        if dirs::home_dir().is_some() {
            assert_eq!(paths.len(), 1);
            assert!(paths[0].ends_with(".kube/config"));
        } else {
            assert!(paths.is_empty());
        }
    }
}
