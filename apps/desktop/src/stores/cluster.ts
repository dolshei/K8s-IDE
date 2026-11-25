import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export type ClusterStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface ClusterEntry {
  id: string;
  name: string;
  contextName: string;
  status: ClusterStatus;
  errorMessage?: string;
}

export const useClusterStore = defineStore('cluster', () => {
  const clusters = ref<ClusterEntry[]>([]);
  const activeClusterId = ref<string | null>(null);

  const activeCluster = computed(() =>
    clusters.value.find((c) => c.id === activeClusterId.value) ?? null,
  );

  function setActive(id: string) {
    activeClusterId.value = id;
  }

  function addCluster(entry: ClusterEntry) {
    clusters.value.push(entry);
  }

  function updateStatus(id: string, status: ClusterStatus, errorMessage?: string) {
    const c = clusters.value.find((c) => c.id === id);
    if (c) {
      c.status = status;
      c.errorMessage = errorMessage;
    }
  }

  return { clusters, activeClusterId, activeCluster, setActive, addCluster, updateStatus };
});
