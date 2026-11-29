<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { useI18n } from 'vue-i18n';
import type { StoredEvent } from '../../stores/events';

const props = defineProps<{
  events: StoredEvent[];
  follow: boolean;
}>();

const { t } = useI18n();

const parentRef = ref<HTMLElement | null>(null);

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: props.events.length,
    getScrollElement: () => parentRef.value,
    estimateSize: () => 32,
    overscan: 10,
  })),
);

const items = computed(() => rowVirtualizer.value.getVirtualItems());
const totalSize = computed(() => rowVirtualizer.value.getTotalSize());

watch(
  () => props.events.length,
  async () => {
    if (!props.follow) return;
    await nextTick();
    const el = parentRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  },
);

function typeClass(eventType: string): string {
  if (eventType === 'Warning') return 'type-warning';
  return 'type-normal';
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString();
}
</script>

<template>
  <div class="events-table-wrapper">
    <!-- Header -->
    <div
      class="et-header"
      role="row"
    >
      <div class="et-th col-type">{{ t('events.colType') }}</div>
      <div class="et-th col-reason">{{ t('events.colReason') }}</div>
      <div class="et-th col-object">{{ t('events.colObject') }}</div>
      <div class="et-th col-namespace">{{ t('events.colNamespace') }}</div>
      <div class="et-th col-count">{{ t('events.colCount') }}</div>
      <div class="et-th col-last">{{ t('events.colLastSeen') }}</div>
      <div class="et-th col-message">{{ t('events.colMessage') }}</div>
    </div>

    <!-- Body -->
    <div
      ref="parentRef"
      class="et-body"
      role="list"
      :aria-label="t('events.tableAriaLabel')"
    >
      <div
        v-if="events.length === 0"
        class="et-status"
      >
        {{ t('events.noEvents') }}
      </div>

      <template v-else>
        <div :style="{ height: `${totalSize}px`, position: 'relative' }">
          <div
            v-for="vr in items"
            :key="events[vr.index].id"
            class="et-row"
            :class="typeClass(events[vr.index].entry.eventType)"
            role="listitem"
            :style="{ height: `${vr.size}px`, transform: `translateY(${vr.start}px)` }"
          >
            <div class="et-td col-type">
              <span :class="['type-badge', typeClass(events[vr.index].entry.eventType)]">
                {{ events[vr.index].entry.eventType }}
              </span>
            </div>
            <div class="et-td col-reason">{{ events[vr.index].entry.reason }}</div>
            <div class="et-td col-object">{{ events[vr.index].entry.involvedObject }}</div>
            <div class="et-td col-namespace">{{ events[vr.index].entry.namespace }}</div>
            <div class="et-td col-count">{{ events[vr.index].entry.count }}</div>
            <div class="et-td col-last">{{ formatTime(events[vr.index].entry.lastTime) }}</div>
            <div
              class="et-td col-message"
              :title="events[vr.index].entry.message"
            >
              {{ events[vr.index].entry.message }}
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.events-table-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.et-header {
  display: flex;
  background: var(--color-bg-elevated);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
  user-select: none;
}

.et-th {
  padding: 0 var(--space-3);
  height: 28px;
  display: flex;
  align-items: center;
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
  overflow: hidden;
  flex-shrink: 0;
}

.et-body {
  flex: 1;
  overflow-y: auto;
  overflow-x: auto;
}

.et-status {
  padding: var(--space-6) var(--space-4);
  color: var(--color-text-secondary);
  text-align: center;
}

.et-row {
  display: flex;
  align-items: center;
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  border-bottom: 1px solid var(--color-border-subtle);
  transition: background 80ms ease;
}

.et-row:hover {
  background: var(--color-bg-hover);
}

.et-row.type-warning {
  background: var(--color-warning-row, rgba(234,179,8,0.04));
}

.et-row.type-warning:hover {
  background: var(--color-warning-row-hover, rgba(234,179,8,0.08));
}

.et-td {
  padding: 0 var(--space-3);
  height: 100%;
  display: flex;
  align-items: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}

/* Column widths */
.col-type      { width: 80px; }
.col-reason    { width: 110px; }
.col-object    { width: 150px; }
.col-namespace { width: 110px; }
.col-count     { width: 55px; }
.col-last      { width: 90px; }
.col-message   { flex: 1; min-width: 200px; }

/* Type badges */
.type-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 3px;
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.type-badge.type-warning {
  background: var(--color-warning-subtle, rgba(234,179,8,0.12));
  color: var(--color-warning, #eab308);
}

.type-badge.type-normal {
  background: var(--color-bg-subtle, rgba(107,114,128,0.08));
  color: var(--color-text-secondary);
}
</style>
