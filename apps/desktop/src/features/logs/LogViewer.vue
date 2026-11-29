<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { useI18n } from 'vue-i18n';
import { useLogsStore } from '../../stores/logs';
import { ansiToHtml } from './ansi';
import type { LogLine } from '../../stores/logs';

const { t } = useI18n();
const store = useLogsStore();

const parentRef = ref<HTMLElement | null>(null);

// Cache rendered HTML by line id; lines are immutable once added.
const htmlCache = new Map<number, string>();
watch(
  () => store.lines.length,
  (len, prevLen) => {
    if (len < (prevLen ?? 0)) htmlCache.clear();
  },
);

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: store.filteredLines.length,
    getScrollElement: () => parentRef.value,
    estimateSize: () => 20,
    overscan: 10,
  })),
);

const items = computed(() => rowVirtualizer.value.getVirtualItems());
const totalSize = computed(() => rowVirtualizer.value.getTotalSize());

// Follow mode: scroll to bottom when new lines arrive
watch(
  () => store.filteredLines.length,
  async () => {
    if (!store.follow) return;
    await nextTick();
    const el = parentRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  },
);

function renderLine(line: LogLine): string {
  const cached = htmlCache.get(line.id);
  if (cached !== undefined) return cached;
  const html = ansiToHtml(line.raw);
  htmlCache.set(line.id, html);
  return html;
}

function formatTs(ts: string): string {
  // ISO → HH:MM:SS.mmm
  const d = new Date(ts);
  return d.toISOString().slice(11, 23);
}

function onScroll(e: Event) {
  const el = e.currentTarget as HTMLElement;
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
  if (!atBottom && store.follow) store.follow = false;
}
</script>

<template>
  <div class="log-viewer" role="log" :aria-label="t('logs.ariaLabel')">
    <!-- Toolbar -->
    <div class="log-toolbar">
      <label class="log-search-label">
        <span class="sr-only">{{ t('logs.searchPlaceholder') }}</span>
        <input
          v-model="store.searchQuery"
          class="log-search"
          type="search"
          :placeholder="t('logs.searchPlaceholder')"
          aria-label="t('logs.searchPlaceholder')"
        />
      </label>

      <label class="log-toggle" :title="t('logs.toggleRegex')">
        <input v-model="store.useRegex" type="checkbox" class="sr-only" />
        <span :class="['log-toggle-btn', { active: store.useRegex }]">.*</span>
      </label>

      <label class="log-toggle" :title="t('logs.toggleTimestamps')">
        <input v-model="store.showTimestamps" type="checkbox" class="sr-only" />
        <span :class="['log-toggle-btn', { active: store.showTimestamps }]">{{ t('logs.ts') }}</span>
      </label>

      <label class="log-toggle" :title="t('logs.toggleFollow')">
        <input v-model="store.follow" type="checkbox" class="sr-only" />
        <span :class="['log-toggle-btn', { active: store.follow }]">{{ t('logs.follow') }}</span>
      </label>

      <span class="log-line-count">{{ t('logs.lineCount', { n: store.filteredLines.length }) }}</span>

      <button
        v-if="store.state === 'streaming'"
        class="log-btn log-btn-stop"
        @click="store.stopStream()"
      >
        {{ t('logs.stop') }}
      </button>

      <button class="log-btn log-btn-clear" @click="store.clear()">
        {{ t('logs.clear') }}
      </button>
    </div>

    <!-- Virtual log list -->
    <div
      ref="parentRef"
      class="log-scroll"
      tabindex="0"
      @scroll="onScroll"
    >
      <div :style="{ height: `${totalSize}px`, width: '100%', position: 'relative' }">
        <div
          v-for="item in items"
          :key="(item.key as string | number)"
          class="log-row"
          :style="{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            transform: `translateY(${item.start}px)`,
          }"
        >
          <span v-if="store.showTimestamps && store.filteredLines[item.index]?.timestamp" class="log-ts">
            {{ formatTs(store.filteredLines[item.index]!.timestamp!) }}
          </span>
          <!-- eslint-disable-next-line vue/no-v-html -->
          <span
            class="log-text"
            v-html="renderLine(store.filteredLines[item.index]!)"
          />
        </div>
      </div>
    </div>

    <!-- Empty / error states -->
    <div v-if="store.state === 'error'" class="log-status log-status-error">
      {{ store.errorMessage }}
    </div>
    <div v-else-if="store.filteredLines.length === 0 && store.state !== 'streaming'" class="log-status">
      {{ t('logs.empty') }}
    </div>
  </div>
</template>

<style scoped>
.log-viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--color-bg-base);
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
}

.log-toolbar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-bg-surface);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.log-search-label {
  flex: 1;
  min-width: 0;
}

.log-search {
  width: 100%;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  padding: 2px var(--space-2);
  outline: none;
}

.log-search:focus {
  border-color: var(--color-accent);
}

.log-toggle {
  cursor: pointer;
}

.log-toggle-btn {
  display: inline-block;
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  user-select: none;
  transition: var(--transition-fast);
}

.log-toggle-btn.active {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: #fff;
}

.log-line-count {
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.log-btn {
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  cursor: pointer;
  transition: var(--transition-fast);
  background: transparent;
}

.log-btn-stop {
  color: var(--color-error);
  border-color: var(--color-error);
}

.log-btn-stop:hover {
  background: var(--color-error);
  color: #fff;
}

.log-btn-clear {
  color: var(--color-text-secondary);
}

.log-btn-clear:hover {
  color: var(--color-text-primary);
  border-color: var(--color-text-secondary);
}

.log-scroll {
  flex: 1;
  overflow-y: auto;
  overflow-x: auto;
  padding: var(--space-2) 0;
}

.log-row {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  padding: 1px var(--space-3);
  line-height: 1.6;
  white-space: pre;
}

.log-row:hover {
  background: var(--color-bg-hover);
}

.log-ts {
  color: var(--color-text-secondary);
  flex-shrink: 0;
  user-select: none;
}

.log-text {
  overflow: visible;
}

.log-status {
  padding: var(--space-4);
  color: var(--color-text-secondary);
  text-align: center;
}

.log-status-error {
  color: var(--color-error);
}

/* Accessibility */
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}
</style>
