use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{ipc::Channel, State};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use kide_core::kubeconfig::ClusterId;
use kide_core::logs::{open_container_log_lines, pump_log_lines, LogStreamParams};
use kide_terminal::exec::attach_exec;

use crate::state::AppState;

// ── Identifiers ───────────────────────────────────────────────────────────────

/// Opaque identifier for a streaming session (log, exec, or PTY).
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(transparent)]
pub struct SessionId(pub String);

impl SessionId {
    pub fn new() -> Self {
        SessionId(Uuid::new_v4().to_string())
    }
}

// ── Parameters ────────────────────────────────────────────────────────────────

/// Parameters for `stream_logs`.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct StreamLogsParams {
    pub follow: bool,
    pub since_seconds: Option<i32>,
    pub tail_lines: Option<i32>,
    pub previous: bool,
    pub timestamps: bool,
}

// ── Channel payloads ──────────────────────────────────────────────────────────

/// A batch of log lines emitted through the log-stream channel.
/// An empty `lines` batch is sent once when the stream has ended.
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct LogPayload {
    pub lines: Vec<String>,
}

/// Terminal output emitted through the exec / PTY channel.
/// `data` is UTF-8 encoded (non-printable bytes are replaced with `?`).
#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TerminalOutput {
    pub data: String,
}

// ── Error ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(tag = "code", rename_all = "PascalCase")]
pub enum SessionError {
    NotFound { message: String },
    Internal { message: String },
}

impl SessionError {
    fn not_found(id: &str) -> Self {
        SessionError::NotFound {
            message: format!("session not found: {id}"),
        }
    }
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Start streaming logs from a container. Returns a `SessionId` to manage the stream.
#[tauri::command]
#[specta::specta]
pub async fn stream_logs(
    state: State<'_, AppState>,
    cluster_id: String,
    namespace: Option<String>,
    pod_name: String,
    container: String,
    params: StreamLogsParams,
    channel: Channel<LogPayload>,
) -> Result<SessionId, SessionError> {
    let ns = namespace.unwrap_or_else(|| "default".to_string());
    let client = state
        .connection
        .get_client(&ClusterId(cluster_id.clone()))
        .await
        .ok_or_else(|| SessionError::Internal {
            message: format!("cluster not connected: {cluster_id}"),
        })?;

    let log_params = LogStreamParams {
        follow: params.follow,
        since_seconds: params.since_seconds,
        tail_lines: params.tail_lines,
        previous: params.previous,
        timestamps: params.timestamps,
    };

    // Open the stream before returning so API errors (no previous container,
    // unknown container, forbidden …) reach the caller instead of an empty log.
    let lines = open_container_log_lines(client, &ns, &pod_name, &container, &log_params)
        .await
        .map_err(|e| SessionError::Internal {
            message: e.user_message(),
        })?;

    let id = SessionId::new();
    let (line_tx, mut line_rx) = tokio::sync::mpsc::channel::<String>(512);
    let cancel = CancellationToken::new();
    let cancel_child = cancel.child_token();

    let pod = pod_name.clone();
    let cont = container.clone();
    let log_task = tokio::spawn(async move {
        pump_log_lines(lines, line_tx, cancel_child, &pod, &cont).await;
    });

    let ch_clone = channel;
    let batch_task = tokio::spawn(async move {
        let mut batch: Vec<String> = Vec::with_capacity(50);
        loop {
            tokio::select! {
                item = line_rx.recv() => {
                    match item {
                        None => {
                            if !batch.is_empty() {
                                let _ = ch_clone.send(LogPayload { lines: std::mem::take(&mut batch) });
                            }
                            // An empty batch marks the end of the stream
                            // (e.g. previous-container logs fully read).
                            let _ = ch_clone.send(LogPayload { lines: Vec::new() });
                            break;
                        }
                        Some(line) => {
                            batch.push(line);
                            if batch.len() >= 500
                                && ch_clone.send(LogPayload { lines: std::mem::take(&mut batch) }).is_err()
                            {
                                break;
                            }
                        }
                    }
                }
                _ = tokio::time::sleep(tokio::time::Duration::from_millis(50)) => {
                    if !batch.is_empty()
                        && ch_clone.send(LogPayload { lines: std::mem::take(&mut batch) }).is_err()
                    {
                        break;
                    }
                }
            }
        }
        cancel.cancel();
    });

    state
        .session_manager
        .insert(
            id.clone(),
            crate::state::SessionHandle {
                tasks: vec![log_task, batch_task],
                stdin: None,
                resize: None,
            },
        )
        .await;

    tracing::debug!(
        session_id = %id.0,
        cluster = %cluster_id,
        pod = %pod_name,
        container = %container,
        "log stream started"
    );
    Ok(id)
}

/// Stop an active log stream.
#[tauri::command]
#[specta::specta]
pub async fn stop_stream(state: State<'_, AppState>, session_id: SessionId) -> Result<(), SessionError> {
    state.session_manager.remove(&session_id).await;
    Ok(())
}

/// Open an exec session on a pod container. Returns a `SessionId`.
#[tauri::command]
#[specta::specta]
pub async fn open_exec(
    state: State<'_, AppState>,
    cluster_id: String,
    namespace: String,
    pod_name: String,
    container: String,
    command: Vec<String>,
    channel: Channel<TerminalOutput>,
) -> Result<SessionId, SessionError> {
    let client = state
        .connection
        .get_client(&ClusterId(cluster_id.clone()))
        .await
        .ok_or_else(|| SessionError::Internal {
            message: format!("cluster not connected: {cluster_id}"),
        })?;

    let id = SessionId::new();
    let (stdout_tx, mut stdout_rx) = tokio::sync::mpsc::channel::<Vec<u8>>(64);
    let cancel = CancellationToken::new();
    let cancel_child = cancel.child_token();

    let relay_task = tokio::spawn(async move {
        while let Some(bytes) = stdout_rx.recv().await {
            let data = String::from_utf8_lossy(&bytes).into_owned();
            if channel.send(TerminalOutput { data }).is_err() {
                break;
            }
        }
    });

    let ns = namespace.clone();
    let pod = pod_name.clone();
    let cont = container.clone();
    let (stdin_tx, _resize_tx) = attach_exec(client, &ns, &pod, &cont, command.clone(), stdout_tx, cancel_child)
        .await
        .map_err(|e| SessionError::Internal { message: e.to_string() })?;

    tracing::debug!(
        session_id = %id.0,
        cluster = %cluster_id,
        pod = %pod_name,
        container = %container,
        cmd = ?command,
        "exec session opened"
    );

    state
        .session_manager
        .insert(
            id.clone(),
            crate::state::SessionHandle {
                tasks: vec![relay_task],
                stdin: Some(stdin_tx),
                resize: None,
            },
        )
        .await;

    // `cancel` is dropped here; CancellationToken drop ≠ cancel(), so the
    // exec tasks self-terminate via channel closure when the session ends.
    drop(cancel);

    Ok(id)
}

/// Open a local PTY shell, optionally injecting the cluster kubeconfig as KUBECONFIG.
#[tauri::command]
#[specta::specta]
pub async fn open_local_shell(
    state: State<'_, AppState>,
    cluster_id: Option<String>,
    channel: Channel<TerminalOutput>,
) -> Result<SessionId, SessionError> {
    let kubeconfig_path = if let Some(ref cid) = cluster_id {
        state.repo.get(cid).await.ok().flatten().map(|r| r.kubeconfig_path)
    } else {
        None
    };

    let id = SessionId::new();
    let (stdout_tx, mut stdout_rx) = tokio::sync::mpsc::channel::<Vec<u8>>(64);
    let cancel = CancellationToken::new();
    let cancel_child = cancel.child_token();

    let relay_task = tokio::spawn(async move {
        while let Some(bytes) = stdout_rx.recv().await {
            let data = String::from_utf8_lossy(&bytes).into_owned();
            if channel.send(TerminalOutput { data }).is_err() {
                break;
            }
        }
    });

    let (stdin_tx, resize_tx) = kide_terminal::pty::open_pty(kubeconfig_path, stdout_tx, cancel_child)
        .await
        .map_err(|e| SessionError::Internal { message: e.to_string() })?;

    tracing::debug!(
        session_id = %id.0,
        cluster_id = ?cluster_id,
        "local PTY shell opened"
    );

    state
        .session_manager
        .insert(
            id.clone(),
            crate::state::SessionHandle {
                tasks: vec![relay_task],
                stdin: Some(stdin_tx),
                resize: Some(resize_tx),
            },
        )
        .await;

    // CancellationToken drop ≠ cancel(); tasks self-terminate via channel closure when
    // the session is removed and stdin_tx/resize_tx are dropped.
    drop(cancel);

    Ok(id)
}

/// Send bytes to an exec or PTY session's stdin.
#[tauri::command]
#[specta::specta]
pub async fn write_stdin(state: State<'_, AppState>, session_id: SessionId, data: Vec<u8>) -> Result<(), SessionError> {
    state
        .session_manager
        .write_stdin(&session_id, data)
        .await
        .map_err(|e| SessionError::Internal { message: e })
}

/// Notify a session of a terminal resize.
#[tauri::command]
#[specta::specta]
pub async fn resize_session(
    state: State<'_, AppState>,
    session_id: SessionId,
    cols: u16,
    rows: u16,
) -> Result<(), SessionError> {
    state
        .session_manager
        .send_resize(&session_id, cols, rows)
        .await
        .map_err(|e| SessionError::not_found(&e))
}

/// Close any kind of session (stream, exec, or PTY).
#[tauri::command]
#[specta::specta]
pub async fn close_session(state: State<'_, AppState>, session_id: SessionId) -> Result<(), SessionError> {
    state.session_manager.remove(&session_id).await;
    Ok(())
}
