import { Channel } from '@tauri-apps/api/core';
import { commands } from '@kide/bindings';

export type {
  SessionId,
  SessionError,
  LogPayload,
  StreamLogsParams,
  TerminalOutput,
} from '@kide/bindings';

import type {
  SessionId as SessionIdType,
  LogPayload as LogPayloadType,
  StreamLogsParams as StreamLogsParamsType,
  TerminalOutput as TerminalOutputType,
} from '@kide/bindings';

/** Start streaming logs from a pod container. Returns a SessionId. */
export function streamLogs(
  clusterId: string,
  namespace: string | null,
  podName: string,
  container: string,
  params: StreamLogsParamsType,
  onData: (payload: LogPayloadType) => void,
): Promise<SessionIdType> {
  const ch = new Channel<LogPayloadType>();
  ch.onmessage = onData;
  return commands.streamLogs(clusterId, namespace, podName, container, params, ch);
}

/** Stop an active log stream. */
export function stopStream(sessionId: SessionIdType): Promise<void> {
  return commands.stopStream(sessionId).then(() => {});
}

/** Open an exec session on a pod container. Returns a SessionId. */
export function openExec(
  clusterId: string,
  namespace: string,
  podName: string,
  container: string,
  command: string[],
  onData: (payload: TerminalOutputType) => void,
): Promise<SessionIdType> {
  const ch = new Channel<TerminalOutputType>();
  ch.onmessage = onData;
  return commands.openExec(clusterId, namespace, podName, container, command, ch);
}

/** Open a local PTY shell with optional cluster kubeconfig injected. Returns a SessionId. */
export function openLocalShell(
  clusterId: string | null,
  onData: (payload: TerminalOutputType) => void,
): Promise<SessionIdType> {
  const ch = new Channel<TerminalOutputType>();
  ch.onmessage = onData;
  return commands.openLocalShell(clusterId, ch);
}

/** Send bytes to an exec or PTY session's stdin. */
export function writeStdin(sessionId: SessionIdType, data: number[]): Promise<void> {
  return commands.writeStdin(sessionId, data).then(() => {});
}

/** Notify a session of a terminal resize. */
export function resizeSession(sessionId: SessionIdType, cols: number, rows: number): Promise<void> {
  return commands.resizeSession(sessionId, cols, rows).then(() => {});
}

/** Close any kind of session (stream, exec, or PTY). */
export function closeSession(sessionId: SessionIdType): Promise<void> {
  return commands.closeSession(sessionId).then(() => {});
}
