import type { UpdateInfo } from '@kide/bindings';

export function checkUpdate(): Promise<UpdateInfo | null> {
  return Promise.resolve(null);
}

export function installUpdate(): Promise<void> {
  return Promise.resolve();
}
