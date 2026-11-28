import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export interface ParsedSearch {
  nameFilter: string;
  labelSelectors: Record<string, string>;
}

/** Parse a search string: plain text = name filter, `key=value` = label selector */
export function parseSearch(raw: string): ParsedSearch {
  const parts = raw.trim().split(/\s+/);
  const labelSelectors: Record<string, string> = {};
  const nameParts: string[] = [];

  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      const key = part.slice(0, eqIdx).trim();
      const val = part.slice(eqIdx + 1).trim();
      if (key) labelSelectors[key] = val;
    } else if (part) {
      nameParts.push(part);
    }
  }

  return { nameFilter: nameParts.join(' '), labelSelectors };
}

export const useNavigationStore = defineStore('navigation', () => {
  // Per-cluster selected namespaces: clusterId -> string[]
  const selectedNamespacesByCluster = ref<Record<string, string[]>>({});

  const activeClusterId = ref<string | null>(null);

  const searchQuery = ref<string>('');

  const paletteOpen = ref<boolean>(false);

  const helpOpen = ref<boolean>(false);

  const selectedNamespaces = computed<string[]>(() => {
    if (!activeClusterId.value) return [];
    return selectedNamespacesByCluster.value[activeClusterId.value] ?? [];
  });

  const parsedSearch = computed<ParsedSearch>(() => parseSearch(searchQuery.value));

  function setActiveCluster(id: string | null) {
    activeClusterId.value = id;
  }

  function setSelectedNamespaces(clusterId: string, namespaces: string[]) {
    selectedNamespacesByCluster.value = {
      ...selectedNamespacesByCluster.value,
      [clusterId]: [...namespaces],
    };
  }

  function toggleNamespace(clusterId: string, ns: string) {
    const current = selectedNamespacesByCluster.value[clusterId] ?? [];
    const idx = current.indexOf(ns);
    const next = idx >= 0 ? current.filter((n) => n !== ns) : [...current, ns];
    setSelectedNamespaces(clusterId, next);
  }

  function clearNamespaces(clusterId: string) {
    setSelectedNamespaces(clusterId, []);
  }

  function setSearchQuery(q: string) {
    searchQuery.value = q;
  }

  function openPalette() {
    paletteOpen.value = true;
  }

  function closePalette() {
    paletteOpen.value = false;
  }

  function toggleHelp() {
    helpOpen.value = !helpOpen.value;
  }

  function closeHelp() {
    helpOpen.value = false;
  }

  return {
    selectedNamespacesByCluster,
    activeClusterId,
    searchQuery,
    paletteOpen,
    helpOpen,
    selectedNamespaces,
    parsedSearch,
    setActiveCluster,
    setSelectedNamespaces,
    toggleNamespace,
    clearNamespaces,
    setSearchQuery,
    openPalette,
    closePalette,
    toggleHelp,
    closeHelp,
  };
});
