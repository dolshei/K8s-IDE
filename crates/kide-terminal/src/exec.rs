use std::sync::Arc;

use futures::StreamExt;
use k8s_openapi::api::core::v1::Pod;
use kube::{
    api::{AttachParams, TerminalSize},
    Api, Client,
};
use thiserror::Error;
use tokio::{io::AsyncWriteExt, sync::mpsc};
use tokio_util::{io::ReaderStream, sync::CancellationToken};

#[derive(Debug, Error)]
pub enum ExecError {
    #[error("kube error: {0}")]
    Kube(#[from] kube::Error),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
}

/// Start an interactive TTY exec session in a container.
///
/// Shell auto-select: empty `command` tries `/bin/bash`, falls back to `/bin/sh`.
/// Returns `(stdin_tx, resize_tx)`. Drop/cancel to terminate.
pub async fn attach_exec(
    client: Arc<Client>,
    namespace: &str,
    pod_name: &str,
    container: &str,
    command: Vec<String>,
    stdout_tx: mpsc::Sender<Vec<u8>>,
    cancel: CancellationToken,
) -> Result<(mpsc::Sender<Vec<u8>>, mpsc::Sender<(u16, u16)>), ExecError> {
    let api: Api<Pod> = Api::namespaced((*client).clone(), namespace);

    let cmd = if command.is_empty() {
        vec![
            "/bin/sh".to_string(),
            "-c".to_string(),
            "exec /bin/bash 2>/dev/null || exec /bin/sh".to_string(),
        ]
    } else {
        command
    };

    let ap_params = AttachParams {
        container: Some(container.to_string()),
        stdin: true,
        stdout: true,
        stderr: false,
        tty: true,
        ..Default::default()
    };

    let mut attached = api.exec(pod_name, cmd.as_slice(), &ap_params).await?;
    let mut term_size_tx = attached.terminal_size();
    let status_rx = attached.take_status();

    let ap_stdin = attached.stdin().expect("stdin is enabled");
    let ap_stdout = attached.stdout().expect("stdout is enabled");

    let (stdin_tx, mut stdin_rx) = mpsc::channel::<Vec<u8>>(16);
    let (resize_tx, mut resize_rx) = mpsc::channel::<(u16, u16)>(4);

    // Stdout reader task: forward container output to channel
    let stdout_cancel = cancel.clone();
    tokio::spawn(async move {
        let mut stream = ReaderStream::new(ap_stdout);
        loop {
            tokio::select! {
                biased;
                () = stdout_cancel.cancelled() => break,
                chunk = stream.next() => {
                    match chunk {
                        None | Some(Err(_)) => break,
                        Some(Ok(bytes)) => {
                            if stdout_tx.send(bytes.to_vec()).await.is_err() {
                                break;
                            }
                        }
                    }
                }
            }
        }
    });

    // Stdin + resize driver task
    let stdin_cancel = cancel.clone();
    tokio::spawn(async move {
        let mut writer = ap_stdin;
        loop {
            tokio::select! {
                biased;
                () = stdin_cancel.cancelled() => break,
                data = stdin_rx.recv() => {
                    match data {
                        None => break,
                        Some(bytes) => {
                            if writer.write_all(&bytes).await.is_err() {
                                break;
                            }
                        }
                    }
                }
                size = resize_rx.recv() => {
                    if let Some((cols, rows)) = size {
                        if let Some(ref mut tx) = term_size_tx {
                            let _ = tx.try_send(TerminalSize { width: cols, height: rows });
                        }
                    }
                }
            }
        }
    });

    // Exit code logger task
    let pod = pod_name.to_string();
    let cont = container.to_string();
    tokio::spawn(async move {
        if let Some(rx) = status_rx {
            if let Some(status) = rx.await {
                tracing::info!(
                    pod = %pod,
                    container = %cont,
                    status = ?status,
                    "exec session exited"
                );
            }
        }
    });

    Ok((stdin_tx, resize_tx))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exec_error_is_send_sync() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<ExecError>();
    }
}
