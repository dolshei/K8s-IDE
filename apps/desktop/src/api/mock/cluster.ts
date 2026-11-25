import type { ClusterInfo, ClusterStatusChanged, PodInfo } from '../cluster';

const MOCK_PODS: PodInfo[] = [
  { name: 'nginx-abc12', namespace: 'default', phase: 'Running', ready: 1, total: 1, restarts: 0 },
  { name: 'coredns-xyz99', namespace: 'kube-system', phase: 'Running', ready: 1, total: 1, restarts: 0 },
];

const MOCK_CLUSTERS: ClusterInfo[] = [
  {
    id: 'mock-00000000',
    name: 'local-kind',
    server: 'https://127.0.0.1:6443',
    authKind: { type: 'Certificate' },
    color: '#4a90e2',
    favorite: true,
    kubeconfigPath: '~/.kube/config',
    contextName: 'kind-kind',
  },
];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function listPods(_namespace: string | null): Promise<PodInfo[]> {
  return Promise.resolve(MOCK_PODS);
}

export function listClusters(): Promise<ClusterInfo[]> {
  return Promise.resolve(MOCK_CLUSTERS);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function importKubeconfig(_path: string | null, _text: string | null): Promise<string[]> {
  return Promise.resolve(['mock-00000000']);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function removeCluster(_id: string): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function connect(_id: string): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function disconnect(_id: string): Promise<void> {}

export function updateClusterMeta(
  id: string,
  color: string | null,
  favorite: boolean | null,
): Promise<ClusterInfo> {
  const cluster = MOCK_CLUSTERS.find((c) => c.id === id) ?? MOCK_CLUSTERS[0];
  return Promise.resolve({
    ...cluster,
    color: color ?? cluster.color,
    favorite: favorite ?? cluster.favorite,
  });
}

export const clusterEvents = {
  statusChanged: {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    listen: (_cb: (event: { payload: ClusterStatusChanged }) => void) => Promise.resolve(() => {}),
  },
};
