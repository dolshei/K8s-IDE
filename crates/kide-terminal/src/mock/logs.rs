use tokio::sync::mpsc;

/// Fake log generator that emits one line every 100ms until the receiver is dropped.
pub async fn run_fake_log_stream(tx: mpsc::Sender<String>) {
    let mut counter = 0u64;
    loop {
        tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
        counter += 1;
        let line = format!("2026-01-01T00:00:00Z [mock] 파드 로그 #{counter} — fake line from mock log generator");
        if tx.send(line).await.is_err() {
            break;
        }
    }
}
