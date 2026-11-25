import type { AppInfo } from '../system';

export function ping(): Promise<string> {
  return Promise.resolve('pong');
}

export function getAppInfo(): Promise<AppInfo> {
  return Promise.resolve({ version: '0.0.0-mock', name: 'kide-desktop' });
}
