import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { clusterApi } from '../api';
import type { ClusterInfo, ConnectionStatus } from '../api/cluster';

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

/** localStorage key that remembers the last cluster the user worked with. */
export const ACTIVE_CLUSTER_STORAGE_KEY = 'kide.activeClusterId';

function readStoredActiveId(): string | null {
  try {
    return globalThis.localStorage?.getItem(ACTIVE_CLUSTER_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function writeStoredActiveId(id: string | null) {
  try {
    if (id) globalThis.localStorage?.setItem(ACTIVE_CLUSTER_STORAGE_KEY, id);
    else globalThis.localStorage?.removeItem(ACTIVE_CLUSTER_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode, tests); remembering is optional.
  }
}

export const useClusterStore = defineStore('cluster', () => {
  const clusters = ref<ClusterInfo[]>([]);
  const statuses = ref<Record<string, ConnectionStatus>>({});
  /** The cluster every screen works against. Survives restarts via localStorage. */
  const activeClusterId = ref<string | null>(null);
  const loadState = ref<LoadState>('idle');
  const errorMessage = ref<string | null>(null);
  let pendingFetch: Promise<void> | null = null;

  /** True once the list is loaded and at least one cluster is registered. */
  const hasClusters = computed(() => loadState.value === 'loaded' && clusters.value.length > 0);
  /** True once the list is loaded and nothing is registered yet. */
  const hasNoClusters = computed(() => loadState.value === 'loaded' && clusters.value.length === 0);

  const activeCluster = computed<ClusterInfo | null>(
    () => clusters.value.find((c) => c.id === activeClusterId.value) ?? null,
  );

  function statusOf(id: string): ConnectionStatus {
    return statuses.value[id] ?? { type: 'Disconnected' };
  }

  /** Status of the active cluster, `Disconnected` when none is selected. */
  const activeStatus = computed<ConnectionStatus>(() =>
    activeClusterId.value ? statusOf(activeClusterId.value) : { type: 'Disconnected' },
  );

  /** Id of the active cluster only while it is connected; screens query this one. */
  const connectedActiveId = computed<string | null>(() =>
    activeCluster.value && activeStatus.value.type === 'Connected' ? activeCluster.value.id : null,
  );

  const connectedClusters = computed<ClusterInfo[]>(() =>
    clusters.value.filter((c) => statusOf(c.id).type === 'Connected'),
  );

  function setActive(id: string | null) {
    activeClusterId.value = id;
    writeStoredActiveId(id);
  }

  /** Makes a registered cluster the one every screen works against. */
  function selectCluster(id: string) {
    if (!clusters.value.some((c) => c.id === id)) return;
    setActive(id);
  }

  async function doFetch() {
    loadState.value = 'loading';
    errorMessage.value = null;
    try {
      clusters.value = await clusterApi.listClusters();
      loadState.value = 'loaded';
      // Restore the last used cluster, and drop a selection that no longer exists.
      const wanted = activeClusterId.value ?? readStoredActiveId();
      const exists = wanted !== null && clusters.value.some((c) => c.id === wanted);
      activeClusterId.value = exists ? wanted : null;
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      loadState.value = 'error';
    }
  }

  /** Reloads the cluster list. Concurrent callers share one IPC call. */
  function fetchClusters(): Promise<void> {
    if (pendingFetch) return pendingFetch;
    pendingFetch = doFetch().finally(() => {
      pendingFetch = null;
    });
    return pendingFetch;
  }

  /** Loads the cluster list only if it has not been loaded yet. */
  async function ensureLoaded(): Promise<void> {
    if (loadState.value === 'loaded') return;
    await fetchClusters();
  }

  /** Connects a cluster and makes it the active one, since that is what the user asked for. */
  async function connect(id: string) {
    selectCluster(id);
    statuses.value[id] = { type: 'Connecting' };
    try {
      await clusterApi.connect(id);
    } catch (err) {
      statuses.value[id] = { type: 'Error', code: 'connect-failed', message: String(err) };
    }
  }

  /**
   * Called once at start-up: reconnects the cluster the user last worked with.
   * Never throws and never blocks start-up; a failure only shows as the card's
   * Error status. Returns the id it tried, or null.
   */
  async function autoConnectLastUsed(): Promise<string | null> {
    try {
      await ensureLoaded();
    } catch {
      return null;
    }
    const id = activeClusterId.value;
    if (!id || statusOf(id).type !== 'Disconnected') return null;
    void connect(id);
    return id;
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
    if (activeClusterId.value === id) setActive(null);
    delete statuses.value[id];
  }

  async function updateClusterMeta(id: string, color: string | null, favorite: boolean | null) {
    const updated = await clusterApi.updateClusterMeta(id, color, favorite);
    const idx = clusters.value.findIndex((c) => c.id === id);
    if (idx >= 0) clusters.value[idx] = updated;
  }

  function handleStatusChanged(id: string, status: ConnectionStatus) {
    statuses.value[id] = status;
    // A connection that came up on its own becomes active only when nothing else is.
    if (status.type === 'Connected' && activeClusterId.value === null) setActive(id);
  }

  return {
    clusters,
    statuses,
    activeClusterId,
    activeCluster,
    activeStatus,
    connectedActiveId,
    connectedClusters,
    loadState,
    errorMessage,
    hasClusters,
    hasNoClusters,
    fetchClusters,
    ensureLoaded,
    selectCluster,
    connect,
    autoConnectLastUsed,
    disconnect,
    importKubeconfig,
    removeCluster,
    updateClusterMeta,
    handleStatusChanged,
    statusOf,
  };
});
