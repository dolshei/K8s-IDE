use std::io::{Read, Write};
use std::sync::{Arc, Mutex};

use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use thiserror::Error;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

#[derive(Debug, Error)]
pub enum PtyError {
    #[error("pty error: {0}")]
    Pty(String),
}

/// Spawn a local PTY shell and wire up async I/O channels.
///
/// Returns `(stdin_tx, resize_tx)`. Drop/cancel to terminate.
/// Shell selection: Windows → `powershell.exe`, Unix → `$SHELL` or `/bin/bash`.
/// If `kubeconfig_path` is provided it is injected as `KUBECONFIG` for kubectl access.
pub async fn open_pty(
    kubeconfig_path: Option<String>,
    stdout_tx: mpsc::Sender<Vec<u8>>,
    cancel: CancellationToken,
) -> Result<(mpsc::Sender<Vec<u8>>, mpsc::Sender<(u16, u16)>), PtyError> {
    let pty_system = native_pty_system();

    let pair = pty_system
        .openpty(PtySize {
            rows: 24,
            cols: 80,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| PtyError::Pty(e.to_string()))?;

    let mut cmd = default_shell_command();
    if let Some(ref kc) = kubeconfig_path {
        cmd.env("KUBECONFIG", kc);
    }

    // Spawn child then drop the slave — the child already holds the fd.
    // SlavePty is !Send so must be dropped before any .await.
    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| PtyError::Pty(e.to_string()))?;
    drop(pair.slave);

    let reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| PtyError::Pty(e.to_string()))?;
    let writer = pair.master.take_writer().map_err(|e| PtyError::Pty(e.to_string()))?;
    let master_arc: Arc<Mutex<Box<dyn portable_pty::MasterPty + Send>>> = Arc::new(Mutex::new(pair.master));

    // ── Stdout reader thread ──────────────────────────────────────────────────
    tokio::task::spawn_blocking(move || {
        let mut reader = reader;
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    if stdout_tx.blocking_send(buf[..n].to_vec()).is_err() {
                        break;
                    }
                }
            }
        }
    });

    // ── Stdin writer: async channel → sync writer thread ─────────────────────
    let (stdin_tx, mut stdin_rx) = mpsc::channel::<Vec<u8>>(16);
    let (bridge_tx, bridge_rx) = std::sync::mpsc::channel::<Vec<u8>>();

    tokio::spawn(async move {
        while let Some(data) = stdin_rx.recv().await {
            if bridge_tx.send(data).is_err() {
                break;
            }
        }
    });

    tokio::task::spawn_blocking(move || {
        let mut writer = writer;
        for data in bridge_rx {
            if writer.write_all(&data).is_err() {
                break;
            }
        }
    });

    // ── Resize channel ────────────────────────────────────────────────────────
    let (resize_tx, mut resize_rx) = mpsc::channel::<(u16, u16)>(4);
    let master_for_resize = master_arc.clone();
    tokio::spawn(async move {
        while let Some((cols, rows)) = resize_rx.recv().await {
            let master = master_for_resize.clone();
            tokio::task::spawn_blocking(move || {
                if let Ok(m) = master.lock() {
                    let _ = m.resize(PtySize {
                        rows,
                        cols,
                        pixel_width: 0,
                        pixel_height: 0,
                    });
                }
            })
            .await
            .ok();
        }
    });

    // ── Cancel → kill child ───────────────────────────────────────────────────
    let child_arc = Arc::new(Mutex::new(child));
    tokio::spawn(async move {
        cancel.cancelled().await;
        let child = child_arc.clone();
        tokio::task::spawn_blocking(move || {
            if let Ok(mut c) = child.lock() {
                let _ = c.kill();
            }
        })
        .await
        .ok();
        drop(master_arc);
    });

    Ok((stdin_tx, resize_tx))
}

fn default_shell_command() -> CommandBuilder {
    #[cfg(windows)]
    {
        CommandBuilder::new("powershell.exe")
    }
    #[cfg(not(windows))]
    {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/bash".to_string());
        CommandBuilder::new(shell)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pty_error_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<PtyError>();
    }
}
