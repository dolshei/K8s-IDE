import { commands } from '@kide/bindings';

export type { UpdateInfo } from '@kide/bindings';

import type { UpdateInfo as UpdateInfoType } from '@kide/bindings';

/** Checks for a pending update. Returns null if already up to date or the check fails. */
export function checkUpdate(): Promise<UpdateInfoType | null> {
  return commands.updateCheck();
}

/** Downloads and installs the update, then restarts the app. */
export function installUpdate(): Promise<void> {
  return commands.updateInstall().then(() => {});
}
