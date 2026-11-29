import { commands } from '@kide/bindings';

export type { CrashReport } from '@kide/bindings';

import type { CrashReport as CrashReportType } from '@kide/bindings';

/** Returns the crash report from the previous session, or null if the previous session was clean. */
export function checkCrashReport(): Promise<CrashReportType | null> {
  return commands.crashReportCheck();
}

/** Clears the crash report so it is not shown again. */
export function clearCrashReport(): Promise<void> {
  return commands.crashReportClear().then(() => {});
}
