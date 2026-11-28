# Mutation Contract — M3

이 문서는 M3에서 추가된 리소스 변경 IPC 명령과 타입을 정의한다.
모든 명령은 `apps/desktop/src-tauri/src/ipc/mutate.rs`에 등록되며
TypeScript 바인딩은 `packages/bindings/src/bindings.ts`에 자동 생성된다.

## 원칙

- 모든 변경은 **미리보기 → 확인 → 적용** 순서를 따른다.
- 적용은 Server-Side Apply(field manager `k8s-ide`)를 기본으로 한다.
- 충돌 시 `force=true`는 사용자가 명시적으로 선택할 때만 허용한다.
- 보호 클러스터에서는 모든 변경에 이름 입력 확인을 요구한다.
- 읽기 전용 클러스터에서는 변경 UI 자체를 숨긴다.

## 에러 타입: `MutationError`

| code | 의미 | 추가 필드 |
|------|------|-----------|
| `Conflict` | SSA 필드 소유권 충돌 | `managedBy?: string` |
| `Forbidden` | RBAC 권한 없음 | — |
| `Invalid` | 필드 검증 실패 | `fieldErrors: FieldError[]` |
| `NotFound` | 리소스가 없음 | — |
| `Internal` | 서버 내부 오류 | — |

## 타입

### `FieldError`
```typescript
{ field: string; message: string }
```

### `DiffEntry`
```typescript
{
  path: string;        // JSONPath-style (e.g. ".spec.replicas")
  before: string | null; // null = 추가된 필드
  after:  string | null; // null = 삭제된 필드
}
```

### `DiffResult`
```typescript
{
  resourceRef: ResourceRef;
  entries: DiffEntry[];
  hasConflict: boolean;
}
```

### `PropagationPolicy`
```typescript
"Foreground" | "Background" | "Orphan"
```

## 명령

### `previewApply(resourceRef, yaml) → DiffResult`
서버 측 dry-run(`dryRun=All`)을 실행하고 현재 상태와의 정규화 diff를 반환한다.

### `applyResource(resourceRef, yaml, force) → void`
Server-Side Apply로 리소스를 반영한다. `force=true`이면 충돌 필드를 강제 인수한다.

### `deleteResources(refs, propagation) → void`
하나 이상의 리소스를 삭제한다. `propagation`으로 cascading 방식을 지정한다.

### `scaleResource(resourceRef, replicas) → void`
workload의 replicas를 `replicas`로 변경한다(scale subresource 사용).

### `restartResource(resourceRef) → void`
`kubectl.kubernetes.io/restartedAt` 어노테이션을 현재 시각으로 패치해 롤링 재시작을 유발한다.

### `cordonNode(resourceRef) → void`
노드를 `unschedulable=true`로 패치한다(cordon).

### `uncordonNode(resourceRef) → void`
노드를 `unschedulable=false`로 패치한다(uncordon).
