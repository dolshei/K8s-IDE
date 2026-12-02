/**
 * Composable that initialises a Monaco YAML editor inside a container element.
 * monaco-yaml is configured once globally (idempotent) and then reused per instance.
 */
import { onMounted, onBeforeUnmount, ref, watch, type Ref } from 'vue';
import * as monaco from 'monaco-editor';

// ── Global monaco-yaml setup (runs once) ─────────────────────────────────────

let yamlConfigured = false;

async function ensureYamlLanguage(): Promise<void> {
  if (yamlConfigured) return;
  yamlConfigured = true;

  const { configureMonacoYaml } = await import('monaco-yaml');
  const { withLegacyWebWorker } = await import('./monacoWorkers');

  configureMonacoYaml(withLegacyWebWorker(monaco), {
    validate: true,
    enableSchemaRequest: false,
    hover: true,
    completion: true,
    schemas: [],
  });
}

// ── Composable ────────────────────────────────────────────────────────────────

export interface UseMonacoEditorOptions {
  /** The container element ref where Monaco will mount. */
  containerRef: Ref<HTMLElement | null>;
  /** Initial YAML content. */
  initialValue?: string;
  /** Whether the editor is read-only. */
  readOnly?: Ref<boolean> | boolean;
  /** Called whenever the editor content changes. */
  onChange?: (value: string) => void;
}

export interface UseMonacoEditorReturn {
  /** Current editor value. */
  value: Ref<string>;
  /** Replace the editor content programmatically. */
  setValue: (v: string) => void;
  /** Force a layout recalculation (call after container resize). */
  layout: () => void;
}

export function useMonacoEditor(options: UseMonacoEditorOptions): UseMonacoEditorReturn {
  const value = ref(options.initialValue ?? '');

  let editor: monaco.editor.IStandaloneCodeEditor | null = null;
  let suppressChange = false;

  const readOnlyValue = (): boolean => {
    if (typeof options.readOnly === 'boolean') return options.readOnly;
    if (options.readOnly) return options.readOnly.value;
    return false;
  };

  onMounted(async () => {
    await ensureYamlLanguage();

    if (!options.containerRef.value) return;

    editor = monaco.editor.create(options.containerRef.value, {
      value: value.value,
      language: 'yaml',
      theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'vs-dark' : 'vs',
      readOnly: readOnlyValue(),
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      lineNumbers: 'on',
      renderWhitespace: 'boundary',
      folding: true,
      automaticLayout: true,
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, 'Courier New', monospace",
      tabSize: 2,
    });

    editor.onDidChangeModelContent(() => {
      if (suppressChange) return;
      const v = editor!.getValue();
      value.value = v;
      options.onChange?.(v);
    });

    const mql = matchMedia('(prefers-color-scheme: dark)');
    const onThemeChange = (e: MediaQueryListEvent) => {
      monaco.editor.setTheme(e.matches ? 'vs-dark' : 'vs');
    };
    mql.addEventListener('change', onThemeChange);

    (editor as unknown as { _mqlCleanup?: () => void })._mqlCleanup = () =>
      mql.removeEventListener('change', onThemeChange);
  });

  onBeforeUnmount(() => {
    if (editor) {
      (editor as unknown as { _mqlCleanup?: () => void })._mqlCleanup?.();
      editor.dispose();
      editor = null;
    }
  });

  if (options.readOnly && typeof options.readOnly !== 'boolean') {
    watch(options.readOnly, (v) => {
      editor?.updateOptions({ readOnly: v });
    });
  }

  function setValue(v: string): void {
    value.value = v;
    if (!editor) return;
    suppressChange = true;
    editor.setValue(v);
    suppressChange = false;
  }

  function layout(): void {
    editor?.layout();
  }

  return { value, setValue, layout };
}
