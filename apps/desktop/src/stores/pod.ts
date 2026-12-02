import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { PodInfo } from '../api/cluster';
import type { ResourceObject } from '../api/resource';
import { useWatchCache } from '../composables/useWatchCache';
import { podStatus } from '../features/resources/kinds/workloads/status';

export type { PodInfo };

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

/** Maps watched Pod objects to the compact rows of the Clusters screen. */
export function toPodInfo(obj: ResourceObject): PodInfo {
  const s = podStatus(obj.rawJson);
  return {
    name: obj.name,
    namespace: obj.namespace ?? '',
    phase: s.reason,
    ready: s.readyContainers,
    total: s.totalContainers,
    restarts: s.restarts,
  };
}

/** Pods of one cluster, kept live through the resource watch (not `list_pods`). */
export const usePodStore = defineStore('pod', () => {
  const watchCache = useWatchCache();
  const clusterId = ref<string | null>(null);
  const errorMessage = ref<string | null>(null);

  const pods = computed<PodInfo[]>(() =>
    watchCache.rows.value
      .map(toPodInfo)
      .sort((a, b) => a.namespace.localeCompare(b.namespace) || a.name.localeCompare(b.name)),
  );

  const loadState = computed<LoadState>(() => {
    if (errorMessage.value) return 'error';
    switch (watchCache.state.value) {
      case 'syncing': return 'loading';
      case 'live':    return 'loaded';
      case 'error':   return 'error';
      default:        return 'idle';
    }
  });

  /** Starts watching pods of a connected cluster in every namespace. */
  async function watchCluster(id: string) {
    if (clusterId.value === id && loadState.value !== 'idle' && loadState.value !== 'error') return;
    clusterId.value = id;
    errorMessage.value = null;
    try {
      await watchCache.start({
        clusterId: id,
        group: '',
        version: 'v1',
        kind: 'Pod',
        namespace: null,
        name: null,
      });
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
    }
  }

  /** The watched Pod object, e.g. for its containers. */
  function podObject(namespace: string, name: string): ResourceObject | null {
    return (
      watchCache.rows.value.find((o) => (o.namespace ?? '') === namespace && o.name === name) ?? null
    );
  }

  async function clear() {
    clusterId.value = null;
    errorMessage.value = null;
    await watchCache.stop();
  }

  return { pods, loadState, errorMessage, clusterId, watchCluster, podObject, clear };
});
