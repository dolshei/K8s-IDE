# 리소스 계약 — M2

이 문서는 M2 리소스 탐색 마일스톤의 IPC 계약을 정의합니다.  
Rust 정의 위치: `apps/desktop/src-tauri/src/ipc/resource.rs`  
TypeScript 생성 위치: `packages/bindings/src/bindings.ts` (`pnpm bindings`)

---

## 핵심 타입

### `ResourceRef`

리소스 종류 또는 개별 리소스를 가리키는 완전한 포인터.

```typescript
type ResourceRef = {
  clusterId: string;       // ClusterId (SHA-256 hex)
  group: string;           // API 그룹. 코어 그룹은 "" (빈 문자열)
  version: string;         // 예: "v1", "v1beta1"
  kind: string;            // 예: "Pod", "Deployment"
  namespace?: string;      // 없으면 클러스터 범위 또는 전체 네임스페이스
  name?: string;           // 없으면 종류 전체를 가리킴
};
```

### `ResourceKindInfo`

API Discovery로 발견한 리소스 종류 메타데이터.

```typescript
type ResourceKindInfo = {
  group: string;
  version: string;
  kind: string;
  plural: string;          // 소문자 복수형, 예: "pods"
  namespaced: boolean;
  verbs: string[];         // list, get, watch, create, update, patch, delete …
  printerColumns: PrinterColumn[];
};

type PrinterColumn = {
  name: string;
  jsonPath: string;        // 객체 기준 JSONPath, 예: ".status.phase"
  columnType: string;      // "string" | "integer" | "boolean" | "date"
  priority: number;        // 0 = 항상 표시, 1+ = -o wide 에서만
};
```

### `ResourceObject`

Kubernetes 리소스의 직렬화 표현.

```typescript
type ResourceObject = {
  rawJson: string;          // 전체 오브젝트 JSON
  name: string;
  namespace?: string;
  uid: string;
  resourceVersion: string;
  creationTimestamp?: string; // ISO 8601
  labels: LabelEntry[];
};

type LabelEntry = { key: string; value: string };
```

### `ResourceEvent`

Watch 구독 시 Tauri 이벤트 `resource-event`로 전달되는 변경 알림.

```typescript
type ResourceEvent =
  | { type: "ADDED";    object: ResourceObject }
  | { type: "MODIFIED"; object: ResourceObject }
  | { type: "DELETED";  uid: string }
  | { type: "SYNCED" };   // 초기 목록 완료 시 한 번 발송
```

### `CanIResult`

RBAC 권한 확인 결과.

```typescript
type CanIResult = {
  allowed: boolean;
  reason?: string;
};
```

### `SubscriptionId`

`subscribe_resource_list`가 반환하는 불투명 구독 식별자.

---

## IPC 커맨드

### `list_kinds(clusterId)`

```typescript
listKinds(clusterId: string): Promise<ResourceKindInfo[]>
```

연결된 클러스터의 모든 리소스 종류를 반환합니다.  
클러스터가 연결되지 않았으면 빈 배열을 반환합니다(오류 없음).  
**구현 예정:** M2-02 (API Discovery)

---

### `get_resource(resourceRef)`

```typescript
getResource(resourceRef: ResourceRef): Promise<ResourceObject | null>
```

단일 리소스를 가져옵니다. 없으면 `null`.  
**구현 예정:** M2-03 (Watch 캐시)

---

### `subscribe_resource_list(resourceRef)`

```typescript
subscribeResourceList(resourceRef: ResourceRef): Promise<SubscriptionId>
```

리소스 종류에 대한 Watch 구독을 시작합니다.  
이벤트는 Tauri 이벤트 `resource-event`로 전달됩니다.  
`resourceRef.name`은 `null`이어야 합니다(종류 전체 구독).  
**구현 예정:** M2-03 (Watch 캐시)

---

### `unsubscribe_resource_list(subscriptionId)`

```typescript
unsubscribeResourceList(subscriptionId: SubscriptionId): Promise<void>
```

Watch 구독을 취소합니다.  
참조 카운트가 0이 되면 30초 후 Watch가 해제됩니다.  
**구현 예정:** M2-03

---

### `can_i(verb, resourceRef)`

```typescript
canI(verb: string, resourceRef: ResourceRef): Promise<CanIResult>
```

현재 클러스터 컨텍스트가 `verb`(list, get, create, update, delete 등)를  
`resourceRef`의 리소스 종류에 대해 수행할 수 있는지 확인합니다.  
Kubernetes `SelfSubjectAccessReview` API를 사용합니다.  
**구현 예정:** M2-02

---

## Tauri 이벤트

### `resource-event`

Watch 구독으로 발생한 리소스 변경을 알립니다.  
100ms 단위로 묶어(batch) 하나의 이벤트 배열로 전송됩니다.

---

## 목(Mock) 구현

`apps/desktop/src/api/mock/resource.ts`는 프런트엔드 개발 및 성능 테스트를 위한 목 구현을 제공합니다:

- `listKinds()` — Pod, Deployment, StatefulSet, Service, ConfigMap, Secret, Namespace, Node 8종 반환
- `getResource()` — 더미 오브젝트 반환
- `subscribeResourceList()` / `unsubscribeResourceList()` — no-op
- `canI()` — 항상 `{ allowed: true }` 반환
- `makeMockPods(count)` — 성능 테스트용 가짜 파드 N개 생성 (최대 5,000개)

---

## 설계 원칙

1. **리소스별 전용 커맨드 없음** — 모든 리소스는 `ResourceRef`와 `ResourceObject`로 처리.  
   화면별 차이는 프런트의 컬럼 정의 레지스트리로 표현.
2. **실시간 반영은 변경분 이벤트** — 전체 목록 재전송이 아닌 Added/Modified/Deleted 이벤트.
3. **구독은 참조 카운트** — 화면을 떠나면 30초 뒤 Watch 해제.
4. **RBAC 오류는 \"권한 없음\" 상태** — 에러가 아닌 별도 UI 상태로 표시.
5. **Secret 값 기본 가림** — 사용자가 개별 항목을 누를 때만 표시 (M2-08).
