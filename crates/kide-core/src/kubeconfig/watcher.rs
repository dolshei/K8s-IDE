//! Watches kubeconfig files for changes and forwards events over a tokio channel.

use notify::{event::ModifyKind, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::PathBuf;
use tokio::sync::mpsc;

use super::KubeconfigError;

/// Signals that a watched kubeconfig file changed on disk.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ChangeEvent {
    /// One of the watched paths was created, modified, or removed.
    KubeconfigChanged,
}

/// Holds the active file watcher. Dropping this stops watching.
pub struct KubeconfigWatcher {
    // Field must stay alive to keep the watcher running.
    _watcher: RecommendedWatcher,
}

impl KubeconfigWatcher {
    /// Starts watching `paths` (non-recursively). Only existing paths are
    /// registered; callers should call [`crate::kubeconfig::discovery::discover_paths`]
    /// and filter with `.exists()` before passing here.
    ///
    /// Returns the watcher handle and a receiver. Drop the receiver to stop
    /// the relay thread.
    pub fn spawn(paths: &[PathBuf]) -> Result<(Self, mpsc::Receiver<ChangeEvent>), KubeconfigError> {
        let (std_tx, std_rx) = std::sync::mpsc::channel::<notify::Result<Event>>();
        let mut watcher = notify::recommended_watcher(move |res| {
            let _ = std_tx.send(res);
        })
        .map_err(KubeconfigError::Watch)?;

        for path in paths {
            watcher
                .watch(path, RecursiveMode::NonRecursive)
                .map_err(KubeconfigError::Watch)?;
        }

        let (tokio_tx, tokio_rx) = mpsc::channel(64);

        std::thread::spawn(move || {
            for result in std_rx {
                let event = match result {
                    Ok(e) => e,
                    Err(err) => {
                        tracing::warn!("kubeconfig watch error: {err}");
                        continue;
                    }
                };
                // React to content/name/generic changes.
                // Metadata-only events (atime, permissions) are excluded to
                // avoid spurious kubeconfig reloads on macOS (FSEvents fires
                // Modify(Metadata(AccessTime)) on reads).
                let relevant = matches!(
                    event.kind,
                    EventKind::Create(_)
                        | EventKind::Modify(ModifyKind::Data(_))
                        | EventKind::Modify(ModifyKind::Name(_))
                        | EventKind::Modify(ModifyKind::Any)
                        | EventKind::Modify(ModifyKind::Other)
                        | EventKind::Remove(_)
                );
                if relevant && tokio_tx.blocking_send(ChangeEvent::KubeconfigChanged).is_err() {
                    break;
                }
            }
        });

        Ok((KubeconfigWatcher { _watcher: watcher }, tokio_rx))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[tokio::test]
    async fn detects_file_modification() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config");
        std::fs::write(&path, b"apiVersion: v1\nkind: Config\n").unwrap();

        let (watcher, mut rx) = KubeconfigWatcher::spawn(std::slice::from_ref(&path)).unwrap();
        // Allow inotify registration to settle.
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;

        // Modify the file.
        {
            let mut f = std::fs::OpenOptions::new().append(true).open(&path).unwrap();
            writeln!(f, "# changed").unwrap();
        }

        let event = tokio::time::timeout(std::time::Duration::from_secs(2), rx.recv()).await;
        assert!(event.is_ok(), "should receive change event within 2 s");
        assert_eq!(event.unwrap(), Some(ChangeEvent::KubeconfigChanged));

        drop(watcher);
    }

    // inotify (Linux) guarantees no event for pure reads; FSEvents (macOS) and
    // ReadDirectoryChangesW (Windows) have coarser granularity and may fire on
    // atime changes, so this test is Linux-only.
    #[cfg(target_os = "linux")]
    #[tokio::test]
    async fn no_event_for_access_only() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config");
        std::fs::write(&path, b"apiVersion: v1\n").unwrap();

        let (_watcher, mut rx) = KubeconfigWatcher::spawn(std::slice::from_ref(&path)).unwrap();
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;

        // Read-only access — should not trigger an event.
        let _content = std::fs::read(&path).unwrap();

        let event = tokio::time::timeout(std::time::Duration::from_millis(300), rx.recv()).await;
        assert!(event.is_err(), "read-only access must not produce an event");
    }
}
