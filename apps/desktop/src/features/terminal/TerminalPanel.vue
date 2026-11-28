<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTerminalStore } from '../../stores/terminal';
import TerminalPane from './TerminalPane.vue';
import TerminalTabs from './TerminalTabs.vue';

const { t } = useI18n();
const store = useTerminalStore();

const panelRef = ref<HTMLElement | null>(null);
const panelHeight = ref(300);

const paneMap = new Map<string, InstanceType<typeof TerminalPane>>();

function setPaneRef(tabId: string) {
  return (el: unknown) => {
    if (el) {
      paneMap.set(tabId, el as InstanceType<typeof TerminalPane>);
    } else {
      paneMap.delete(tabId);
    }
  };
}

function fitActivePane() {
  if (store.activeTabId) {
    paneMap.get(store.activeTabId)?.fit();
  }
}

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  resizeObserver = new ResizeObserver(() => fitActivePane());
  if (panelRef.value) resizeObserver.observe(panelRef.value);
});

onUnmounted(() => {
  resizeObserver?.disconnect();
});

watch(
  () => store.activeTabId,
  () => {
    // Let the new pane render before fitting
    setTimeout(() => fitActivePane(), 50);
  },
);

watch(
  () => store.isOpen,
  (open) => {
    if (open) setTimeout(() => fitActivePane(), 50);
  },
);

function addShellTab() {
  store.addShellTab(null);
}

// Drag-resize handle
function startResize(e: MouseEvent) {
  e.preventDefault();
  const startY = e.clientY;
  const startH = panelHeight.value;

  function onMove(ev: MouseEvent) {
    panelHeight.value = Math.max(120, Math.min(600, startH - (ev.clientY - startY)));
    fitActivePane();
  }

  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}
</script>

<template>
  <div
    v-if="store.isOpen"
    ref="panelRef"
    class="terminal-panel"
    :style="{ height: `${panelHeight}px` }"
    :aria-label="t('terminal.panelLabel')"
  >
    <div
      class="terminal-panel-resize"
      role="separator"
      :aria-label="t('terminal.resize')"
      @mousedown="startResize"
    />
    <TerminalTabs
      :tabs="store.tabs"
      :active-tab-id="store.activeTabId"
      @select="store.setActiveTab"
      @close="store.closeTab"
      @add="addShellTab"
    />
    <div class="terminal-panel-body">
      <TerminalPane
        v-for="tab in store.tabs"
        v-show="tab.id === store.activeTabId"
        :key="tab.id"
        :ref="setPaneRef(tab.id)"
        :tab="tab"
      />
    </div>
  </div>
</template>

<style scoped>
.terminal-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  background: #1e1e2e;
  border-top: 1px solid var(--color-border);
  overflow: hidden;
}

.terminal-panel-resize {
  height: 4px;
  background: transparent;
  cursor: row-resize;
  flex-shrink: 0;
  transition: background var(--transition-fast);
}

.terminal-panel-resize:hover {
  background: var(--color-accent);
}

.terminal-panel-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}
</style>
