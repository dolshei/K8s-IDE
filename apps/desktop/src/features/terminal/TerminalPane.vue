<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { terminalApi } from '../../api';
import type { SessionId, TerminalOutput } from '../../api/terminal';
import type { TerminalTab } from '../../stores/terminal';

const props = defineProps<{
  tab: TerminalTab;
}>();

const containerRef = ref<HTMLElement | null>(null);

let _term: Terminal | null = null;
let _fitAddon: FitAddon | null = null;
let _sessionId: SessionId | null = null;

function fit() {
  _fitAddon?.fit();
}

defineExpose({ fit });

onMounted(async () => {
  if (!containerRef.value) return;

  _term = new Terminal({
    fontSize: 13,
    fontFamily: '"Cascadia Code", "Fira Code", Consolas, monospace',
    convertEol: true,
    scrollback: 5000,
    cursorBlink: true,
    theme: {
      background: '#1e1e2e',
      foreground: '#cdd6f4',
      cursor: '#f5e0dc',
      selectionBackground: '#45475a',
      black: '#45475a',
      red: '#f38ba8',
      green: '#a6e3a1',
      yellow: '#f9e2af',
      blue: '#89b4fa',
      magenta: '#f5c2e7',
      cyan: '#89dceb',
      white: '#bac2de',
      brightBlack: '#585b70',
      brightRed: '#f38ba8',
      brightGreen: '#a6e3a1',
      brightYellow: '#f9e2af',
      brightBlue: '#89b4fa',
      brightMagenta: '#f5c2e7',
      brightCyan: '#89dceb',
      brightWhite: '#a6adc8',
    },
  });

  _fitAddon = new FitAddon();
  _term.loadAddon(_fitAddon);
  _term.open(containerRef.value);
  _fitAddon.fit();

  _term.onData((data) => {
    if (!_sessionId) return;
    const bytes = Array.from(new TextEncoder().encode(data));
    terminalApi.writeStdin(_sessionId, bytes).catch(() => {});
  });

  _term.onResize(({ cols, rows }) => {
    if (!_sessionId) return;
    terminalApi.resizeSession(_sessionId, cols, rows).catch(() => {});
  });

  try {
    if (props.tab.type === 'shell') {
      _sessionId = await terminalApi.openLocalShell(
        props.tab.clusterId,
        (payload: TerminalOutput) => _term?.write(payload.data),
      );
    } else {
      _sessionId = await terminalApi.openExec(
        props.tab.clusterId!,
        props.tab.namespace!,
        props.tab.podName!,
        props.tab.container!,
        props.tab.command ?? ['sh'],
        (payload: TerminalOutput) => _term?.write(payload.data),
      );
    }
  } catch (err) {
    _term.write(
      `\r\n\x1b[31mError: ${err instanceof Error ? err.message : String(err)}\x1b[0m\r\n`,
    );
  }
});

onUnmounted(async () => {
  if (_sessionId) {
    await terminalApi.closeSession(_sessionId).catch(() => {});
    _sessionId = null;
  }
  _term?.dispose();
  _term = null;
  _fitAddon = null;
});
</script>

<template>
  <div
    ref="containerRef"
    class="terminal-pane"
  />
</template>

<style scoped>
.terminal-pane {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  background: #1e1e2e;
  padding: 4px;
}

:deep(.xterm) {
  height: 100%;
}

:deep(.xterm-viewport) {
  overflow-y: auto !important;
}
</style>
