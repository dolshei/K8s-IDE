import { commands, type AppInfo } from '@kide/bindings';

export type { AppInfo };

export function ping(): Promise<string> {
  return commands.ping();
}

export function getAppInfo(): Promise<AppInfo> {
  return commands.getAppInfo();
}
