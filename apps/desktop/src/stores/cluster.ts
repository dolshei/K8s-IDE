import { defineStore } from 'pinia';
import { ref } from 'vue';
import { clusterApi } from '../api';
import type { ClusterInfo, ConnectionStatus } from '../api/cluster';

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

export const useClusterStore = defineStore('cluster', () => {
  const clusters = ref<ClusterInfo[]>([]);
  const statuses = ref<Record<string, ConnectionStatus>>({});
  const activeClusterId = ref<string | null>(null);
  const loadState = ref<LoadState>('idle');
  const errorMessage = ref<string | null>(null);

  async function fetchClusters() {
    loadState.value = 'loading';
    errorMessage.value = null;
    try {
      clusters.value = await clusterApi.listClusters();
      loadState.value = 'loaded';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      loadState.value = 'error';
    }
  }

  async function connect(id: string) {
    statuses.value[id] = { type: 'Connecting' };
    try {
      await clusterApi.connect(id);
    } catch (err) {
      statuses.value[id] = { type: 'Error', code: 'connect-failed', message: String(err) };
    }
  }

  async function disconnect(id: string) {
    try {
      await clusterApi.disconnect(id);
      statuses.value[id] = { type: 'Disconnected' };
    } catch (err) {
      statuses.value[id] = { type: 'Error', code: 'disconnect-failed', message: String(err) };
    }
  }

  async function importKubeconfig(path: string | null, text: string | null): Promise<string[]> {
    const ids = await clusterApi.importKubeconfig(path, text);
    await fetchClusters();
    return ids;
  }

  async function removeCluster(id: string) {
    await clusterApi.removeCluster(id);
    clusters.value = clusters.value.filter((c) => c.id !== id);
    if (activeClusterId.value === id) activeClusterId.value = null;
    delete statuses.value[id];
  }

  async function updateClusterMeta(id: string, color: string | null, favorite: boolean | null) {
    const updated = await clusterApi.updateClusterMeta(id, color, favorite);
    const idx = clusters.value.findIndex((c) => c.id === id);
    if (idx >= 0) clusters.value[idx] = updated;
  }

  function handleStatusChanged(id: string, status: ConnectionStatus) {
    statuses.value[id] = status;
    if (status.type === 'Connected') activeClusterId.value = id;
  }

  function statusOf(id: string): ConnectionStatus {
    return statuses.value[id] ?? { type: 'Disconnected' };
  }

  return {
    clusters,
    statuses,
    activeClusterId,
    loadState,
    errorMessage,
    fetchClusters,
    connect,
    disconnect,
    importKubeconfig,
    removeCluster,
    updateClusterMeta,
    handleStatusChanged,
    statusOf,
  };
});
