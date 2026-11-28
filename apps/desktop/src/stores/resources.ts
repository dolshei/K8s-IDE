import { defineStore } from 'pinia';
import { ref } from 'vue';
import { resourceApi } from '../api/mock';
import { makeMockPods } from '../api/mock/resource';
import type { ResourceKindInfo, ResourceObject } from '../api/resource';

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

export const useResourceStore = defineStore('resources', () => {
  const kinds = ref<ResourceKindInfo[]>([]);
  const selectedKind = ref<ResourceKindInfo | null>(null);
  const rows = ref<ResourceObject[]>([]);
  const loadState = ref<LoadState>('idle');
  const errorMessage = ref<string | null>(null);
  const clusterId = ref<string>('mock');

  async function loadKinds(cid: string) {
    clusterId.value = cid;
    kinds.value = await resourceApi.listKinds(cid);
  }

  async function selectKind(kind: ResourceKindInfo | null) {
    selectedKind.value = kind;
    if (!kind) {
      rows.value = [];
      loadState.value = 'idle';
      return;
    }
    loadState.value = 'loading';
    errorMessage.value = null;
    try {
      if (kind.kind === 'Pod') {
        rows.value = makeMockPods(5000);
      } else {
        await resourceApi.subscribeResourceList({
          clusterId: clusterId.value,
          group: kind.group,
          version: kind.version,
          kind: kind.kind,
          namespace: null,
          name: null,
        });
        rows.value = [];
      }
      loadState.value = 'loaded';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      loadState.value = 'error';
    }
  }

  function clear() {
    kinds.value = [];
    selectedKind.value = null;
    rows.value = [];
    loadState.value = 'idle';
    errorMessage.value = null;
  }

  return {
    kinds,
    selectedKind,
    rows,
    loadState,
    errorMessage,
    loadKinds,
    selectKind,
    clear,
  };
});
