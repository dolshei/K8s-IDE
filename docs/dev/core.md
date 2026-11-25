# kide-core 개발 가이드

## 개요

`kide-core`는 Kubernetes 클러스터 연결과 리소스 조회를 담당하는 순수 Rust 라이브러리다.
Tauri 의존성이 없어 단독 테스트가 가능하다.

## 모듈 구조

```
crates/kide-core/src/
├── lib.rs          — 공개 API
├── cluster.rs      — ClusterClient (kube::Client 래퍼)
└── pods.rs         — 파드 목록 조회 (PodSummary)
```

## ClusterClient 사용법

```rust
use kide_core::cluster::ClusterClient;

// 기본 kubeconfig 또는 in-cluster 설정 사용
let client = ClusterClient::try_default().await?;

// 명시적 Config 지정 (테스트 등)
let cfg = Config::from_kubeconfig(&KubeConfigOptions::default()).await?;
let client = ClusterClient::from_config(cfg)?;

// kube::Client 접근
let raw_client = client.inner().clone();
```

## 에러 패턴

```rust
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ClusterError {
    #[error("Kubernetes API error: {0}")]
    Kube(#[from] kube::Error),
    #[error("Kubeconfig error: {0}")]
    Config(#[from] kube::config::KubeconfigError),
}
```

- 라이브러리 에러는 `thiserror` 사용
- Tauri 명령 경계에서만 `.map_err(|e| e.to_string())` 로 변환
- `unwrap()` / `expect()` 는 테스트에서만 허용

## kube-rs 패턴

### 리소스 목록 조회

```rust
use k8s_openapi::api::core::v1::Pod;
use kube::{api::ListParams, Api};

let api: Api<Pod> = Api::namespaced(client.inner().clone(), "default");
let pods = api.list(&ListParams::default()).await?;
```

### 네임스페이스 전체 조회

```rust
let api: Api<Pod> = Api::all(client.inner().clone());
```

### Watch (스트림)

```rust
use futures::StreamExt;
use kube::runtime::watcher;

let stream = watcher(api, watcher::Config::default());
tokio::pin!(stream);
while let Some(event) = stream.next().await {
    match event? {
        watcher::Event::Applied(pod) => { /* 생성/갱신 */ }
        watcher::Event::Deleted(pod) => { /* 삭제 */ }
        watcher::Event::Restarted(pods) => { /* 재동기화 */ }
    }
}
```

### 취소(CancellationToken)

장시간 스트림은 반드시 취소를 지원한다.

```rust
use tokio_util::sync::CancellationToken;

let token = CancellationToken::new();
let child = token.child_token();

tokio::select! {
    _ = child.cancelled() => { /* 취소됨 */ }
    result = do_watch() => { /* 완료 */ }
}
```

## 통합 테스트 (kind)

`#[ignore]` 태그가 붙은 통합 테스트는 로컬 kind 클러스터가 있을 때만 실행한다.

```bash
# 클러스터 생성
./scripts/kind/setup.sh

# 통합 테스트 실행
cargo test --workspace -- --include-ignored

# 클러스터 삭제
./scripts/kind/teardown.sh
```

CI nightly 워크플로(`.github/workflows/nightly.yml`)에서 자동 실행된다.

## 보안 주의사항

- 토큰·인증서·Secret 값은 절대 로그에 남기지 않는다.
- 로그는 `tracing` 크레이트 사용. 메타데이터(이름, 네임스페이스)만 기록한다.
