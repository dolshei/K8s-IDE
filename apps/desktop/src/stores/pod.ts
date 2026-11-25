import { defineStore } from 'pinia';
import { ref } from 'vue';
import { clusterApi } from '../api';
import type { PodInfo } from '../api/cluster';

export type { PodInfo };

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

export const usePodStore = defineStore('pod', () => {
  const pods = ref<PodInfo[]>([]);
  const loadState = ref<LoadState>('idle');
  const errorMessage = ref<string | null>(null);

  async function fetchPods(namespace: string | null = null) {
    loadState.value = 'loading';
    errorMessage.value = null;
    try {
      pods.value = await clusterApi.listPods(namespace);
      loadState.value = 'loaded';
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      loadState.value = 'error';
    }
  }

  function clear() {
    pods.value = [];
    loadState.value = 'idle';
    errorMessage.value = null;
  }

  return { pods, loadState, errorMessage, fetchPods, clear };
});
