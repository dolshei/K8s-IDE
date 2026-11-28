import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export interface TerminalTab {
  id: string;
  title: string;
  type: 'shell' | 'exec';
  clusterId: string | null;
  namespace?: string;
  podName?: string;
  container?: string;
  command?: string[];
}

let _tabCounter = 0;

export const useTerminalStore = defineStore('terminal', () => {
  const tabs = ref<TerminalTab[]>([]);
  const activeTabId = ref<string | null>(null);
  const isOpen = ref(false);

  const activeTab = computed(() => tabs.value.find((t) => t.id === activeTabId.value) ?? null);

  function addShellTab(clusterId: string | null, title?: string): string {
    const id = `tab-${++_tabCounter}`;
    tabs.value.push({
      id,
      title: title ?? `Shell ${_tabCounter}`,
      type: 'shell',
      clusterId,
    });
    activeTabId.value = id;
    isOpen.value = true;
    return id;
  }

  function addExecTab(
    clusterId: string,
    namespace: string,
    podName: string,
    container: string,
    command: string[],
  ): string {
    const id = `tab-${++_tabCounter}`;
    tabs.value.push({
      id,
      title: `${podName}/${container}`,
      type: 'exec',
      clusterId,
      namespace,
      podName,
      container,
      command,
    });
    activeTabId.value = id;
    isOpen.value = true;
    return id;
  }

  function closeTab(id: string) {
    const idx = tabs.value.findIndex((t) => t.id === id);
    if (idx === -1) return;
    tabs.value.splice(idx, 1);
    if (activeTabId.value === id) {
      activeTabId.value = tabs.value[Math.max(0, idx - 1)]?.id ?? null;
    }
    if (tabs.value.length === 0) isOpen.value = false;
  }

  function setActiveTab(id: string) {
    if (tabs.value.some((t) => t.id === id)) {
      activeTabId.value = id;
    }
  }

  function open() {
    isOpen.value = true;
  }

  function close() {
    isOpen.value = false;
  }

  return {
    tabs,
    activeTabId,
    activeTab,
    isOpen,
    addShellTab,
    addExecTab,
    closeTab,
    setActiveTab,
    open,
    close,
  };
});
