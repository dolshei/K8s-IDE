# Cluster IPC 계약 (M1)

## 개요

클러스터 연결·관리를 담당하는 Tauri IPC 계약 문서다.
타입과 커맨드는 `src-tauri/src/ipc/cluster.rs`에 정의되며
TypeScript 바인딩은 `packages/bindings/src/bindings.ts`로 자동 생성된다.
스텁 구현(Mock 데이터 반환)은 M1-01, 실제 구현은 M1-02~M1-07에서 채운다.

---

## 타입

### `ClusterId`

```typescript
type ClusterId = string;  // hex(SHA-256(kubeconfig_path + "\0" + context_name))
```

클러스터를 식별하는 불변 ID. kubeconfig 경로와 context 이름의 SHA-256 해시(16진수).
동일 클러스터를 여러 경로로 가져오면 서로 다른 ID가 생성된다.

### `AuthKind`

```typescript
type AuthKind =
  | { type: "Certificate" }
  | { type: "Token" }
  | { type: "Exec"; plugin: string }   // exec 플러그인 이름 (예: "aws", "gke-gcloud-auth-plugin")
  | { type: "Oidc" }
  | { type: "Unknown" };
```

### `ClusterInfo`

```typescript
type ClusterInfo = {
  id: ClusterId;
  name: string;           // kubeconfig context 이름
  server: string;         // API 서버 URL (예: https://127.0.0.1:6443)
  authKind: AuthKind;
  color: string | null;   // 사용자 지정 색상 태그 (hex, 예: "#4a90e2")
  favorite: boolean;
  kubeconfigPath: string; // 소스 kubeconfig 파일 절대 경로
  contextName: string;    // kubeconfig 내 context 이름
};
```

### `ConnectionStatus`

```typescript
type ConnectionStatus =
  | { type: "Disconnected" }
  | { type: "Connecting" }
  | { type: "Connected"; version: string }  // Kubernetes 서버 버전
  | { type: "Error"; code: string; message: string };
```

### `ClusterStatusChanged`

```typescript
type ClusterStatusChanged = {
  id: ClusterId;
  status: ConnectionStatus;
};
```

---

## 커맨드

### `list_clusters` → `ClusterInfo[]`

현재 등록된 모든 클러스터 목록을 반환한다.

```typescript
await commands.listClusters();
```

### `import_kubeconfig(path, text)` → `ClusterId[]`

kubeconfig 파일을 가져와 새 클러스터를 등록한다.
`path` 또는 `text` 중 하나를 전달한다.
반환값은 새로 등록된 클러스터의 ID 배열이다.

```typescript
await commands.importKubeconfig('/home/user/.kube/config', null);
await commands.importKubeconfig(null, kubeconfigYamlString);
```

**보안**: kubeconfig 파일을 수정하지 않는다. 토큰·인증서 값은 로그에 남기지 않는다.

### `remove_cluster(id)` → `void`

클러스터 등록을 제거한다. kubeconfig 파일은 변경되지 않는다.

### `connect(id)` → `void`

클러스터에 연결한다. 연결 진행 중·완료·실패는
`cluster-status-changed` 이벤트로 비동기 통보된다.

### `disconnect(id)` → `void`

클러스터 연결을 해제한다.

### `update_cluster_meta(id, color, favorite)` → `ClusterInfo`

사용자 메타데이터(색상, 즐겨찾기)를 업데이트한다.
변경된 `ClusterInfo`를 반환한다.

---

## 이벤트

### `cluster-status-changed`

클러스터의 연결 상태가 변경될 때마다 백엔드에서 프런트엔드로 발행된다.

```typescript
import { events } from '@kide/bindings';

const unlisten = await events.clusterStatusChanged.listen((event) => {
  const { id, status } = event.payload;
  // status.type === "Connected" | "Disconnected" | "Connecting" | "Error"
});

// cleanup
unlisten();
```

---

## 소유 경로

| WP | 경로 |
|----|------|
| M1-01 (계약) | `src-tauri/src/ipc/cluster.rs`, `packages/bindings/`, `src/api/cluster*` |
| M1-02 (kubeconfig) | `crates/kide-core/src/kubeconfig/` |
| M1-03 (인증) | `crates/kide-core/src/auth/`, `crates/kide-store/src/secrets.rs` |
| M1-04 (저장소) | `crates/kide-store/` |
| M1-05 (클러스터 화면) | `src/features/clusters/`, `src/stores/cluster.ts` |
| M1-06 (설정 화면) | `src/features/settings/` |
| M1-07 (연결 풀) | `crates/kide-core/src/connection/` |
| M1-08 (E2E) | 모든 경로 (검증만) |
