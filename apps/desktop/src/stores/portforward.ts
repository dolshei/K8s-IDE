import { defineStore } from 'pinia';
import { ref } from 'vue';
import { portforwardApi } from '../api';
import type { PortForwardInfo, PortForwardParams, PortForwardStatus } from '../api/portforward';

export const usePortForwardStore = defineStore('portforward', () => {
  const sessions = ref<PortForwardInfo[]>([]);
  const activeClusterId = ref<string | null>(null);

  async function load(clusterId: string) {
    activeClusterId.value = clusterId;
    sessions.value = await portforwardApi.listPortForwards(clusterId);
  }

  async function start(params: PortForwardParams): Promise<string> {
    const id = await portforwardApi.startPortForward(params);
    sessions.value.push({ id, params, status: 'connecting' });
    return id;
  }

  async function stop(id: string): Promise<void> {
    await portforwardApi.stopPortForward(id);
    sessions.value = sessions.value.filter((s) => s.id !== id);
  }

  function handleStatusChanged(id: string, status: PortForwardStatus) {
    const session = sessions.value.find((s) => s.id === id);
    if (session) {
      session.status = status;
    }
  }

  function clear() {
    sessions.value = [];
    activeClusterId.value = null;
  }

  return { sessions, activeClusterId, load, start, stop, handleStatusChanged, clear };
});
