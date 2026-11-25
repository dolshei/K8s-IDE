<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import YamlWorker from 'monaco-yaml/yaml.worker?worker';
import { configureMonacoYaml } from 'monaco-yaml';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

// Vite ?worker imports return constructors — cast to any to satisfy monaco's Environment type
/* eslint-disable @typescript-eslint/no-explicit-any */
window.MonacoEnvironment = {
  getWorker(_: string, label: string): Worker {
    if (label === 'yaml') return new (YamlWorker as any)();
    if (label === 'json') return new (jsonWorker as any)();
    if (label === 'css' || label === 'scss' || label === 'less') return new (cssWorker as any)();
    if (label === 'html' || label === 'handlebars' || label === 'razor')
      return new (htmlWorker as any)();
    if (label === 'typescript' || label === 'javascript') return new (tsWorker as any)();
    return new (editorWorker as any)();
  },
};
/* eslint-enable @typescript-eslint/no-explicit-any */

const SAMPLE_YAML = `apiVersion: v1
kind: Pod
metadata:
  name: example-pod
  namespace: default
  labels:
    app: example
spec:
  containers:
    - name: nginx
      image: nginx:latest
      ports:
        - containerPort: 80
`;

const monacoContainer = ref<HTMLElement | null>(null);
const xtermContainer = ref<HTMLElement | null>(null);
const imeResult = ref('(IME 입력 대기 중…)');

let editor: monaco.editor.IStandaloneCodeEditor | null = null;
let terminal: Terminal | null = null;
let fitAddon: FitAddon | null = null;

onMounted(() => {
  configureMonacoYaml(monaco, {
    enableSchemaRequest: false,
    hover: true,
    completion: true,
    validate: true,
    format: { enable: true },
    schemas: [],
  });

  if (monacoContainer.value) {
    editor = monaco.editor.create(monacoContainer.value, {
      value: SAMPLE_YAML,
      language: 'yaml',
      theme: 'vs-dark',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
      scrollBeyondLastLine: false,
      wordWrap: 'on',
    });
  }

  if (xtermContainer.value) {
    terminal = new Terminal({
      cursorBlink: true,
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
      fontSize: 13,
      theme: {
        background: '#0f1117',
        foreground: '#e8eaf0',
        cursor: '#5b8af5',
      },
    });
    fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(xtermContainer.value);
    fitAddon.fit();

    terminal.writeln('\x1b[32m$ kubectl get pods -n default\x1b[0m');
    terminal.writeln('NAME          READY   STATUS    RESTARTS   AGE');
    terminal.writeln('nginx-abc12   1/1     Running   0          5m');
    terminal.writeln('');
    terminal.write('\x1b[32m$ \x1b[0m');

    terminal.onData((data) => {
      imeResult.value = `마지막 입력: ${JSON.stringify(data)}`;
      terminal!.write(data);
    });
  }
});

onUnmounted(() => {
  editor?.dispose();
  terminal?.dispose();
});
</script>

<template>
  <div class="dev-demo">
    <header class="demo-header">
      <h2>WebView 호환성 데모</h2>
      <p class="demo-note">
        이 화면은 개발 모드에서만 표시됩니다.
      </p>
    </header>

    <div class="demo-panels">
      <section class="panel">
        <h3 class="panel-title">
          Monaco Editor (YAML)
        </h3>
        <div
          ref="monacoContainer"
          class="monaco-container"
          aria-label="Monaco YAML 에디터"
        />
      </section>

      <section class="panel">
        <h3 class="panel-title">
          xterm.js 터미널
        </h3>
        <div
          ref="xtermContainer"
          class="xterm-container"
          aria-label="xterm 터미널"
        />
        <p class="ime-result">
          {{ imeResult }}
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.dev-demo {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: var(--space-4);
  gap: var(--space-4);
  background: var(--color-bg-base);
}

.demo-header h2 {
  font-size: var(--font-size-lg);
  color: var(--color-text-primary);
  margin-bottom: var(--space-1);
}

.demo-note {
  font-size: var(--font-size-sm);
  color: var(--color-warning);
}

.demo-panels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-4);
  flex: 1;
  min-height: 0;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-height: 0;
}

.panel-title {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.monaco-container {
  flex: 1;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
  min-height: 300px;
}

.xterm-container {
  flex: 1;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
  min-height: 300px;
  padding: var(--space-2);
  background: #0f1117;
}

.ime-result {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-family: var(--font-mono);
}
</style>
