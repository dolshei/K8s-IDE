import type {
  SessionId,
  LogPayload,
  StreamLogsParams,
  TerminalOutput,
} from '@kide/bindings';

let _sessionCounter = 0;
function newId(): SessionId {
  return `mock-session-${++_sessionCounter}`;
}

const _sessions = new Map<string, ReturnType<typeof setInterval>>();

/**
 * Fake log stream. `previous=true` emits a short fixed log of the earlier
 * container and then the empty end-of-stream batch; otherwise one line every
 * 100ms until stopped.
 */
export function streamLogs(
  _clusterId: string,
  _namespace: string | null,
  podName: string,
  container: string,
  params: StreamLogsParams,
  onData: (payload: LogPayload) => void,
): Promise<SessionId> {
  const id = newId();
  if (params.previous) {
    setTimeout(() => {
      onData({
        lines: [
          `2026-01-01T00:00:00.000000001Z [${podName}/${container}] 이전 컨테이너 시작 — previous instance started`,
          `2026-01-01T00:00:01.5Z [${podName}/${container}] \u001b[31mpanic: mock failure\u001b[0m`,
        ],
      });
      onData({ lines: [] });
    }, 50);
    return Promise.resolve(id);
  }
  let count = 0;
  const timer = setInterval(() => {
    count++;
    onData({
      lines: [
        `2026-01-01T00:00:00Z [${podName}] 목 로그 #${count} — fake log line from mock`,
      ],
    });
  }, 100);
  _sessions.set(id, timer);
  return Promise.resolve(id);
}

export function stopStream(sessionId: SessionId): Promise<void> {
  const timer = _sessions.get(sessionId);
  if (timer) {
    clearInterval(timer);
    _sessions.delete(sessionId);
  }
  return Promise.resolve();
}

/** Fake exec: echoes stdin back as stdout. */
export function openExec(
  _clusterId: string,
  _namespace: string,
  podName: string,
  container: string,
  _command: string[],
  onData: (payload: TerminalOutput) => void,
): Promise<SessionId> {
  const id = newId();
  onData({ data: `\r\n[mock exec] ${podName}/${container} $ ` });
  // Store a marker so closeSession cleans up
  _sessions.set(id, 0 as unknown as ReturnType<typeof setInterval>);
  return Promise.resolve(id);
}

export function openLocalShell(
  clusterId: string | null,
  onData: (payload: TerminalOutput) => void,
): Promise<SessionId> {
  const id = newId();
  onData({ data: `\r\n[mock shell] KUBECONFIG=${clusterId ?? 'none'} $ ` });
  _sessions.set(id, 0 as unknown as ReturnType<typeof setInterval>);
  return Promise.resolve(id);
}

export function writeStdin(_sessionId: SessionId, data: number[]): Promise<void> {
  // Echo is handled by onData callbacks set up in openExec/openLocalShell
  void data;
  return Promise.resolve();
}

export function resizeSession(sessionId: SessionId, cols: number, rows: number): Promise<void> {
  void [sessionId, cols, rows];
  return Promise.resolve();
}

export function closeSession(sessionId: SessionId): Promise<void> {
  const timer = _sessions.get(sessionId);
  if (timer) {
    clearInterval(timer);
    _sessions.delete(sessionId);
  }
  return Promise.resolve();
}
