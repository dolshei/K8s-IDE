import { describe, expect, it, vi } from 'vitest';
import type * as Monaco from 'monaco-editor';

vi.mock('monaco-yaml/yaml.worker?worker', () => ({
  default: class {
    postMessage = vi.fn();
  },
}));

import { withLegacyWebWorker } from '../monacoWorkers';

function fakeMonaco() {
  const createWebWorker = vi.fn((opts: Monaco.editor.IInternalWebWorkerOptions) => ({ opts }));
  const monaco = {
    editor: { createWebWorker, create: vi.fn() },
    languages: { register: vi.fn() },
  } as unknown as typeof Monaco;
  return { monaco, createWebWorker };
}

function fakeWorker() {
  return { postMessage: vi.fn() } as unknown as Worker & { postMessage: ReturnType<typeof vi.fn> };
}

describe('withLegacyWebWorker', () => {
  it('starts the worker for legacy options and sends the start-up messages in order', () => {
    const { monaco, createWebWorker } = fakeMonaco();
    const worker = fakeWorker();
    const startWorker = vi.fn(() => worker);
    const createData = { enableSchemaRequest: false };

    withLegacyWebWorker(monaco, startWorker).editor.createWebWorker({
      label: 'yaml',
      moduleId: 'monaco-yaml/yaml.worker',
      createData,
    } as unknown as Monaco.editor.IInternalWebWorkerOptions);

    expect(startWorker).toHaveBeenCalledWith('yaml');
    expect(worker.postMessage.mock.calls).toEqual([['ignore'], [createData]]);
    expect(createWebWorker).toHaveBeenCalledWith({ worker, host: undefined, keepIdleModels: undefined });
  });

  it('passes calls that already carry a worker through unchanged', () => {
    const { monaco, createWebWorker } = fakeMonaco();
    const startWorker = vi.fn();
    const opts = { worker: fakeWorker() };

    withLegacyWebWorker(monaco, startWorker).editor.createWebWorker(opts);

    expect(startWorker).not.toHaveBeenCalled();
    expect(createWebWorker).toHaveBeenCalledWith(opts);
  });

  it('keeps the rest of the Monaco API and leaves the original untouched', () => {
    const { monaco, createWebWorker } = fakeMonaco();
    const wrapped = withLegacyWebWorker(monaco, vi.fn());

    expect(wrapped.editor.create).toBe(monaco.editor.create);
    expect(wrapped.languages).toBe(monaco.languages);
    expect(monaco.editor.createWebWorker).toBe(createWebWorker);
  });

});
