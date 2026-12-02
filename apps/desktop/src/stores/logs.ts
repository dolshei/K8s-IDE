import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { terminalApi } from '../api';
import type { LogPayload, SessionId, StreamLogsParams } from '../api/terminal';

export interface LogLine {
  id: number;
  raw: string;
  timestamp: string | null;
}

/**
 * - `streaming`: stream open, lines may still arrive
 * - `ended`: the server closed the stream (all previous logs read, or the container stopped)
 * - `stopped`: the user stopped it
 */
export type LogSessionState = 'idle' | 'streaming' | 'ended' | 'stopped' | 'error';

/** IPC errors arrive as `{ code, message }` objects, not `Error` instances. */
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const m = (err as { message: unknown }).message;
    if (typeof m === 'string') return m;
  }
  return String(err);
}

let _lineCounter = 0;

function parseLine(raw: string): LogLine {
  // Extract leading RFC3339 timestamp if present
  const m = raw.match(/^(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s+(.*)/);
  return {
    id: ++_lineCounter,
    raw: m ? m[2] : raw,
    timestamp: m ? m[1] : null,
  };
}

export const useLogsStore = defineStore('logs', () => {
  const lines = ref<LogLine[]>([]);
  const sessionId = ref<SessionId | null>(null);
  const state = ref<LogSessionState>('idle');
  const errorMessage = ref<string | null>(null);

  // Search / filter
  const searchQuery = ref('');
  const useRegex = ref(false);
  const showTimestamps = ref(true);
  const follow = ref(true);

  // Compile the regex only when the pattern or mode changes, not on every line.
  const compiledRegex = computed<RegExp | null>(() => {
    if (!useRegex.value) return null;
    const q = searchQuery.value.trim();
    if (!q) return null;
    try { return new RegExp(q, 'i'); } catch { return null; }
  });

  const filteredLines = computed<LogLine[]>(() => {
    const q = searchQuery.value.trim();
    if (!q) return lines.value;
    if (useRegex.value) {
      const re = compiledRegex.value;
      if (!re) return lines.value;
      return lines.value.filter((l) => re.test(l.raw));
    }
    const lower = q.toLowerCase();
    return lines.value.filter((l) => l.raw.toLowerCase().includes(lower));
  });

  // Each start bumps the generation so late payloads of an older stream are ignored.
  let generation = 0;

  async function startStream(
    clusterId: string,
    namespace: string | null,
    podName: string,
    container: string,
    params: StreamLogsParams,
  ) {
    if (sessionId.value) await stopStream();
    const gen = ++generation;
    lines.value = [];
    errorMessage.value = null;
    state.value = 'streaming';

    try {
      const id = await terminalApi.streamLogs(
        clusterId,
        namespace,
        podName,
        container,
        params,
        (payload: LogPayload) => {
          if (gen !== generation) return;
          // An empty batch marks the end of the stream.
          if (payload.lines.length === 0) {
            if (state.value === 'streaming') state.value = 'ended';
            return;
          }
          for (const raw of payload.lines) {
            lines.value.push(parseLine(raw));
          }
        },
      );
      if (gen !== generation) {
        // Stopped or restarted while the stream was opening.
        void terminalApi.stopStream(id).catch(() => {});
        return;
      }
      sessionId.value = id;
    } catch (err) {
      if (gen !== generation) return;
      errorMessage.value = errorText(err);
      state.value = 'error';
    }
  }

  async function stopStream() {
    generation++;
    if (state.value === 'streaming') state.value = 'stopped';
    const id = sessionId.value;
    if (!id) return;
    sessionId.value = null;
    try {
      await terminalApi.stopStream(id);
    } catch {
      // best-effort
    }
  }

  function clear() {
    generation++;
    lines.value = [];
    searchQuery.value = '';
    errorMessage.value = null;
    state.value = 'idle';
    sessionId.value = null;
  }

  /** Empties the view but keeps the stream running. */
  function clearLines() {
    lines.value = [];
  }

  /** Stops the stream (releasing the backend session) and resets the view. */
  async function close() {
    await stopStream();
    clear();
  }

  return {
    lines,
    sessionId,
    state,
    errorMessage,
    searchQuery,
    useRegex,
    showTimestamps,
    follow,
    filteredLines,
    startStream,
    stopStream,
    clear,
    clearLines,
    close,
  };
});
