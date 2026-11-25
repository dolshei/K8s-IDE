import { commands, events, type ClusterInfo_Serialize, type PodInfo } from '@kide/bindings';

export type { PodInfo };
export type { ClusterId, AuthKind, ConnectionStatus, ClusterStatusChanged } from '@kide/bindings';

// ClusterInfo as seen by the frontend (what commands return)
export type ClusterInfo = ClusterInfo_Serialize;

// --- Pod commands (M0-07) ---

export function listPods(namespace: string | null): Promise<PodInfo[]> {
  return commands.listPods(namespace);
}

// --- Cluster commands (M1-01 stubs) ---

export function listClusters(): Promise<ClusterInfo[]> {
  return commands.listClusters();
}

export function importKubeconfig(path: string | null, text: string | null): Promise<string[]> {
  return commands.importKubeconfig(path, text);
}

export async function removeCluster(id: string): Promise<void> {
  await commands.removeCluster(id);
}

export async function connect(id: string): Promise<void> {
  await commands.connect(id);
}

export async function disconnect(id: string): Promise<void> {
  await commands.disconnect(id);
}

export function updateClusterMeta(
  id: string,
  color: string | null,
  favorite: boolean | null,
): Promise<ClusterInfo> {
  return commands.updateClusterMeta(id, color, favorite);
}

// --- Events ---

export const clusterEvents = {
  statusChanged: events.clusterStatusChanged,
};
