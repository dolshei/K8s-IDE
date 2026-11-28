# 세션·스트림 IPC 계약 (M4)

## 개요

파드 로그 스트리밍, 컨테이너 exec 세션, 로컬 PTY 터미널을 담당하는 Tauri IPC 계약이다.
타입과 커맨드는 `src-tauri/src/ipc/terminal.rs`에 정의되며
TypeScript 바인딩은 `packages/bindings/src/bindings.ts`로 자동 생성된다.
목(가짜 로그 생성기·에코 셸)이 M4-01에서 제공되고, 실제 구현은 M4-02~M4-04에서 채운다.

---

## 타입

### `SessionId`

```typescript
type SessionId = string; // UUID v4
```

활성 스트리밍 세션을 식별하는 불변 ID.

### `StreamLogsParams`

```typescript
type StreamLogsParams = {
  follow: boolean;         // 로그를 실시간으로 따라갈지
  sinceSeconds: number | null;  // 최근 N초 이내 로그만 가져올 때
  tailLines: number | null;     // 가장 최근 N줄만 가져올 때
  previous: boolean;       // 이전 컨테이너(재시작 전)의 로그
  timestamps: boolean;     // 각 줄에 타임스탬프 포함 여부
};
```

### `LogPayload`

```typescript
type LogPayload = {
  lines: string[]; // 최대 500줄 묶음; 각 줄은 '\n' 미포함
};
```

`stream_logs` 채널을 통해 50ms 또는 500줄마다 전송된다.

### `TerminalOutput`

```typescript
type TerminalOutput = {
  data: string; // UTF-8 터미널 출력 (ANSI 이스케이프 코드 포함 가능)
};
```

`open_exec`, `open_local_shell` 채널을 통해 전송된다.

### `SessionError`

```typescript
type SessionError =
  | { code: "NotFound"; message: string }
  | { code: "Internal"; message: string };
```

---

## 커맨드

### `stream_logs`

```typescript
commands.streamLogs(
  clusterId: string,
  namespace: string | null,
  podName: string,
  container: string,
  params: StreamLogsParams,
  channel: Channel<LogPayload>,
): Promise<SessionId>
```

로그 스트리밍을 시작하고 `SessionId`를 반환한다.
`channel`은 `LogPayload`를 주기적으로 수신한다.
`stop_stream` 또는 `close_session`으로 정리한다.

### `stop_stream`

```typescript
commands.stopStream(sessionId: SessionId): Promise<null>
```

활성 로그 스트림을 중지하고 서버 측 리소스를 해제한다.

### `open_exec`

```typescript
commands.openExec(
  clusterId: string,
  namespace: string,
  podName: string,
  container: string,
  command: string[],
  channel: Channel<TerminalOutput>,
): Promise<SessionId>
```

파드 컨테이너에 exec 세션을 열고 `SessionId`를 반환한다.
`write_stdin`으로 입력을 보내고, `resize_session`으로 창 크기를 변경하고,
`close_session`으로 종료한다.

### `open_local_shell`

```typescript
commands.openLocalShell(
  clusterId: string | null,
  channel: Channel<TerminalOutput>,
): Promise<SessionId>
```

로컬 PTY 셸을 열고 `SessionId`를 반환한다.
`clusterId`가 주어지면 해당 클러스터의 임시 kubeconfig를 `KUBECONFIG`에 주입한다.

### `write_stdin`

```typescript
commands.writeStdin(
  sessionId: SessionId,
  data: number[], // UTF-8 바이트 배열
): Promise<null>
```

exec 또는 PTY 세션의 stdin에 바이트를 전송한다.

### `resize_session`

```typescript
commands.resizeSession(
  sessionId: SessionId,
  cols: number,
  rows: number,
): Promise<null>
```

터미널 창 크기 변경을 세션에 알린다.

### `close_session`

```typescript
commands.closeSession(sessionId: SessionId): Promise<null>
```

스트림, exec, PTY 모든 종류의 세션을 종료하고 서버 측 리소스를 해제한다.

---

## 세션 수명 주기

```
open_*/stream_logs → [SessionId 반환] → write_stdin/resize_session → close_session/stop_stream
```

- 세션은 `SessionId`로 식별된다.
- 패널을 닫거나 클러스터 연결이 끊기면 프런트가 반드시 `close_session`을 호출해야 한다.
- 코어는 세션이 종료될 때 모든 태스크와 채널을 해제한다 (자원 누수 방지).

## 목(Mock) 구현

| 종류 | 동작 |
|------|------|
| 가짜 로그 생성기 | 100ms마다 "목 로그 #N" 한 줄씩 전송 |
| 에코 셸 | stdin 그대로 stdout으로 반환, 개행 시 `$ ` 프롬프트 출력 |

Rust 목: `crates/kide-terminal/src/mock/`
TypeScript 목: `apps/desktop/src/api/mock/terminal.ts`
