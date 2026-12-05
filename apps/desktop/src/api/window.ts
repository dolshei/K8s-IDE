import { isTauri } from '@tauri-apps/api/core';
import { WebviewWindow, getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

export interface OpenWindowOptions {
  /** Window label; a window with this label already open is focused instead. */
  label: string;
  /** App-relative URL, e.g. `/index.html?view=resource&…`. */
  url: string;
  title: string;
  width: number;
  height: number;
  minWidth?: number;
  minHeight?: number;
}

/**
 * Opens an app window, or focuses it when one with the same label is open.
 * Outside Tauri (plain `vite dev`) it falls back to a browser window.
 */
export async function openWindow(opts: OpenWindowOptions): Promise<void> {
  if (!isTauri()) {
    globalThis.open?.(opts.url, opts.label);
    return;
  }
  const existing = await WebviewWindow.getByLabel(opts.label);
  if (existing) {
    await existing.unminimize();
    await existing.setFocus();
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const win = new WebviewWindow(opts.label, {
      url: opts.url,
      title: opts.title,
      width: opts.width,
      height: opts.height,
      minWidth: opts.minWidth,
      minHeight: opts.minHeight,
    });
    void win.once('tauri://created', () => resolve());
    void win.once<unknown>('tauri://error', (e) => reject(new Error(String(e.payload))));
  });
}

/** Closes the window this code runs in. */
export async function closeCurrentWindow(): Promise<void> {
  if (!isTauri()) {
    globalThis.close?.();
    return;
  }
  await getCurrentWebviewWindow().close();
}
