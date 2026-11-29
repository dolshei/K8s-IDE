import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { terminalApi } from '../api';
import type { LogPayload, SessionId, StreamLogsParams } from '../api/terminal';

export interface LogLine {
  id: number;
  raw: string;
  timestamp: string | null;
}

export type LogSessionState = 'idle' | 'streaming' | 'stopped' | 'error';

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

  async function startStream(
    clusterId: string,
    namespace: string | null,
    podName: string,
    container: string,
    params: StreamLogsParams,
  ) {
    if (state.value === 'streaming') await stopStream();
    lines.value = [];
    errorMessage.value = null;
    state.value = 'streaming';

    try {
      sessionId.value = await terminalApi.streamLogs(
        clusterId,
        namespace,
        podName,
        container,
        params,
        (payload: LogPayload) => {
          for (const raw of payload.lines) {
            lines.value.push(parseLine(raw));
          }
        },
      );
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      state.value = 'error';
    }
  }

  async function stopStream() {
    if (!sessionId.value) return;
    try {
      await terminalApi.stopStream(sessionId.value);
    } catch {
      // best-effort
    }
    sessionId.value = null;
    state.value = 'stopped';
  }

  function clear() {
    lines.value = [];
    searchQuery.value = '';
    errorMessage.value = null;
    state.value = 'idle';
    sessionId.value = null;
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
  };
});
