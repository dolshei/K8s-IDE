import { commands, type PodInfo } from '@kide/bindings';

export type { PodInfo };

export function listPods(namespace: string | null): Promise<PodInfo[]> {
  return commands.listPods(namespace);
}
