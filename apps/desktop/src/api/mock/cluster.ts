import type { PodInfo } from '../cluster';

const MOCK_PODS: PodInfo[] = [
  { name: 'nginx-abc12', namespace: 'default', phase: 'Running', ready: 1, total: 1, restarts: 0 },
  { name: 'coredns-xyz99', namespace: 'kube-system', phase: 'Running', ready: 1, total: 1, restarts: 0 },
];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function listPods(_namespace: string | null): Promise<PodInfo[]> {
  return Promise.resolve(MOCK_PODS);
}
