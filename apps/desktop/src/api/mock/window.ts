import type { OpenWindowOptions } from '../window';

export function openWindow(opts: OpenWindowOptions): Promise<void> {
  globalThis.open?.(opts.url, opts.label);
  return Promise.resolve();
}

export function closeCurrentWindow(): Promise<void> {
  globalThis.close?.();
  return Promise.resolve();
}
