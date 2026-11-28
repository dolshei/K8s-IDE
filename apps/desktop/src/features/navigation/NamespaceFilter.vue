<script setup lang="ts">
import { computed, ref } from 'vue';
import { useNavigationStore } from './useNavigationStore';

const props = defineProps<{
  clusterId: string;
  availableNamespaces: string[];
}>();

const navStore = useNavigationStore();
const dropdownOpen = ref(false);

const selectedSet = computed<Set<string>>(
  () => new Set(navStore.selectedNamespacesByCluster[props.clusterId] ?? []),
);

const label = computed<string>(() => {
  const sel = navStore.selectedNamespacesByCluster[props.clusterId] ?? [];
  if (sel.length === 0) return 'All Namespaces';
  if (sel.length === 1) return sel[0];
  return `${sel.length} namespaces`;
});

function toggleNs(ns: string) {
  navStore.toggleNamespace(props.clusterId, ns);
}

function clearAll() {
  navStore.clearNamespaces(props.clusterId);
}

function toggleDropdown() {
  dropdownOpen.value = !dropdownOpen.value;
}

function closeDropdown() {
  dropdownOpen.value = false;
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeDropdown();
}
</script>

<template>
  <div
    class="ns-filter"
    @keydown="onKeydown"
  >
    <button
      class="ns-filter-btn"
      type="button"
      :aria-expanded="dropdownOpen"
      aria-haspopup="listbox"
      @click="toggleDropdown"
    >
      <span class="ns-filter-label">{{ label }}</span>
      <span
        class="ns-filter-chevron"
        aria-hidden="true"
      >▾</span>
    </button>

    <div
      v-if="dropdownOpen"
      class="ns-dropdown"
      role="listbox"
      aria-multiselectable="true"
      :aria-label="'Namespace filter'"
    >
      <button
        class="ns-dropdown-clear"
        type="button"
        @click="clearAll"
      >
        All Namespaces
      </button>
      <div class="ns-dropdown-divider" />
      <button
        v-for="ns in availableNamespaces"
        :key="ns"
        class="ns-dropdown-item"
        type="button"
        role="option"
        :aria-selected="selectedSet.has(ns)"
        @click="toggleNs(ns)"
      >
        <span
          class="ns-check"
          aria-hidden="true"
        >{{ selectedSet.has(ns) ? '✓' : ' ' }}</span>
        <span class="ns-name">{{ ns }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.ns-filter {
  position: relative;
  display: inline-flex;
}

.ns-filter-btn {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-3);
  height: 28px;
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-primary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
  outline: none;
}

.ns-filter-btn:focus-visible {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 25%, transparent);
}

.ns-filter-chevron {
  font-size: 10px;
  color: var(--color-text-secondary);
}

.ns-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 180px;
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  box-shadow: 0 4px 16px color-mix(in srgb, var(--color-text-primary) 10%, transparent);
  z-index: 100;
  padding: var(--space-1) 0;
}

.ns-dropdown-clear {
  display: block;
  width: 100%;
  padding: var(--space-2) var(--space-3);
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-secondary);
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
}

.ns-dropdown-clear:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.ns-dropdown-divider {
  height: 1px;
  background: var(--color-border-subtle);
  margin: var(--space-1) 0;
}

.ns-dropdown-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-2) var(--space-3);
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  font-family: var(--font-mono);
  color: var(--color-text-primary);
  background: none;
  border: none;
  text-align: left;
  cursor: pointer;
}

.ns-dropdown-item:hover,
.ns-dropdown-item:focus-visible {
  background: var(--color-bg-hover);
  outline: none;
}

.ns-dropdown-item[aria-selected='true'] {
  color: var(--color-accent);
}

.ns-check {
  width: 14px;
  font-size: var(--font-size-xs);
  color: var(--color-accent);
  flex-shrink: 0;
}
</style>
