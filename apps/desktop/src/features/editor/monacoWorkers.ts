/**
 * Bridges monaco-yaml 5.x to monaco-editor 0.53+.
 *
 * monaco-yaml (through monaco-worker-manager) still calls
 * `monaco.editor.createWebWorker({ label, moduleId, createData })`, the API of
 * monaco-editor 0.52 and earlier. Since 0.53 that function only accepts a ready
 * `worker`, so the legacy call silently falls back to the plain editor worker.
 * That worker has no YAML handlers and logs
 * "Missing requestHandler or method: doValidation" for every request, and YAML
 * validation, completion and hover never work.
 *
 * `withLegacyWebWorker` gives monaco-yaml a `createWebWorker` that accepts the
 * legacy options: it starts the worker itself and sends the same start-up
 * messages monaco-editor's own language workers send ("ignore", then
 * `createData`).
 */
import type * as Monaco from 'monaco-editor';
import YamlWorker from 'monaco-yaml/yaml.worker?worker';

type MonacoApi = typeof Monaco;

/** The pre-0.53 `createWebWorker` options that monaco-worker-manager passes. */
export interface LegacyWebWorkerOptions {
  label?: string;
  moduleId?: string;
  createData?: unknown;
  host?: Record<string, (...args: unknown[]) => unknown>;
  keepIdleModels?: boolean;
}

type WebWorkerOptions = Monaco.editor.IInternalWebWorkerOptions | LegacyWebWorkerOptions;

function isLegacy(opts: WebWorkerOptions): opts is LegacyWebWorkerOptions {
  return !('worker' in opts);
}

/** Starts the worker for a monaco-yaml label. */
export function createYamlWorker(): Worker {
  return new YamlWorker();
}

/**
 * Returns a copy of the Monaco API whose `editor.createWebWorker` also accepts
 * the legacy options. Calls with a `worker` are passed through unchanged.
 */
export function withLegacyWebWorker(
  monaco: MonacoApi,
  startWorker: (label: string | undefined) => Worker = createYamlWorker,
): MonacoApi {
  const createWebWorker = <T extends object>(
    opts: WebWorkerOptions,
  ): Monaco.editor.MonacoWebWorker<T> => {
    if (!isLegacy(opts)) return monaco.editor.createWebWorker<T>(opts);
    const worker = startWorker(opts.label);
    worker.postMessage('ignore');
    worker.postMessage(opts.createData);
    return monaco.editor.createWebWorker<T>({
      worker,
      host: opts.host,
      keepIdleModels: opts.keepIdleModels,
    });
  };
  return { ...monaco, editor: { ...monaco.editor, createWebWorker } };
}
