import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { resourceApi } from '../api';
import type { ResourceKindInfo, ResourceObject } from '../api/resource';
import { useWatchCache } from '../composables/useWatchCache';

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

export const useResourceStore = defineStore('resources', () => {
  const kinds = ref<ResourceKindInfo[]>([]);
  const selectedKind = ref<ResourceKindInfo | null>(null);
  const errorMessage = ref<string | null>(null);
  const clusterId = ref<string>('');
  const selectedResource = ref<ResourceObject | null>(null);

  const watchCache = useWatchCache();

  const loadState = computed<LoadState>(() => {
    switch (watchCache.state.value) {
      case 'syncing': return 'loading';
      case 'live':    return 'loaded';
      case 'error':   return 'error';
      default:        return 'idle';
    }
  });

  /** Loads the kinds of a cluster. Switching clusters drops the previous selection and watch. */
  async function loadKinds(cid: string) {
    if (cid !== clusterId.value) {
      await watchCache.stop();
      selectedKind.value = null;
      selectedResource.value = null;
      kinds.value = [];
    }
    clusterId.value = cid;
    errorMessage.value = null;
    try {
      kinds.value = await resourceApi.listKinds(cid);
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
    }
  }

  async function selectKind(kind: ResourceKindInfo | null) {
    selectedKind.value = kind;
    if (!kind) {
      await watchCache.stop();
      return;
    }
    errorMessage.value = null;
    try {
      await watchCache.start({
        clusterId: clusterId.value,
        group: kind.group,
        version: kind.version,
        kind: kind.kind,
        namespace: null,
        name: null,
      });
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
    }
  }

  function selectResource(resource: ResourceObject | null) {
    selectedResource.value = resource;
  }

  async function clear() {
    await watchCache.stop();
    kinds.value = [];
    selectedKind.value = null;
    selectedResource.value = null;
    errorMessage.value = null;
  }

  return {
    kinds,
    selectedKind,
    rows: watchCache.rows,
    loadState,
    errorMessage,
    selectedResource,
    loadKinds,
    selectKind,
    selectResource,
    clear,
  };
});
