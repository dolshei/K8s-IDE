use tokio::sync::mpsc;

/// Echo shell: writes "$ " prompt, then echoes each stdin chunk back as stdout.
/// Runs until the output receiver is dropped or stdin sender is closed.
pub async fn run_echo_shell(mut stdin_rx: mpsc::Receiver<Vec<u8>>, stdout_tx: mpsc::Sender<Vec<u8>>) {
    let _ = stdout_tx.send(b"$ ".to_vec()).await;
    while let Some(bytes) = stdin_rx.recv().await {
        if stdout_tx.send(bytes.clone()).await.is_err() {
            break;
        }
        if bytes.iter().any(|&b| b == b'\n' || b == b'\r') && stdout_tx.send(b"$ ".to_vec()).await.is_err() {
            break;
        }
    }
}
