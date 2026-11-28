<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { TerminalTab } from '../../stores/terminal';

const { t } = useI18n();

defineProps<{
  tabs: TerminalTab[];
  activeTabId: string | null;
}>();

const emit = defineEmits<{
  select: [id: string];
  close: [id: string];
  add: [];
}>();
</script>

<template>
  <div
    class="term-tabs"
    role="tablist"
    :aria-label="t('terminal.panelLabel')"
  >
    <button
      v-for="tab in tabs"
      :key="tab.id"
      role="tab"
      :aria-selected="tab.id === activeTabId"
      :class="['term-tab', { active: tab.id === activeTabId }]"
      @click="emit('select', tab.id)"
    >
      <span class="term-tab-title">{{ tab.title }}</span>
      <span
        class="term-tab-close"
        :aria-label="t('terminal.close')"
        @click.stop="emit('close', tab.id)"
      >×</span>
    </button>
    <button
      class="term-tab-add"
      :aria-label="t('terminal.newTab')"
      @click="emit('add')"
    >
      +
    </button>
  </div>
</template>

<style scoped>
.term-tabs {
  display: flex;
  align-items: stretch;
  background: var(--color-bg-surface);
  border-bottom: 1px solid var(--color-border);
  overflow-x: auto;
  flex-shrink: 0;
  min-height: 32px;
}

.term-tab {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: 0 var(--space-3);
  border: none;
  border-right: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  font-family: var(--font-mono);
  cursor: pointer;
  white-space: nowrap;
  transition: background var(--transition-fast), color var(--transition-fast);
  min-width: 80px;
}

.term-tab:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.term-tab.active {
  background: #1e1e2e;
  color: #cdd6f4;
  border-bottom: 2px solid var(--color-accent);
}

.term-tab-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}

.term-tab-close {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  font-size: 14px;
  line-height: 1;
  color: var(--color-text-disabled);
  transition: background var(--transition-fast), color var(--transition-fast);
}

.term-tab-close:hover {
  background: var(--color-error);
  color: #fff;
}

.term-tab-add {
  padding: 0 var(--space-3);
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  transition: color var(--transition-fast);
}

.term-tab-add:hover {
  color: var(--color-text-primary);
}
</style>
