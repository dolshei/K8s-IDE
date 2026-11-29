<script setup lang="ts">
import { computed, ref } from 'vue';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { useI18n } from 'vue-i18n';
import type { HelmRelease } from '../../api/helm';

const props = defineProps<{
  releases: HelmRelease[];
  loading: boolean;
}>();

const emit = defineEmits<{
  uninstall: [release: HelmRelease];
}>();

const { t } = useI18n();

const parentRef = ref<HTMLElement | null>(null);

const rowVirtualizer = useVirtualizer(
  computed(() => ({
    count: props.releases.length,
    getScrollElement: () => parentRef.value,
    estimateSize: () => 32,
    overscan: 8,
  })),
);

const items = computed(() => rowVirtualizer.value.getVirtualItems());
const totalSize = computed(() => rowVirtualizer.value.getTotalSize());

function statusClass(status: HelmRelease['status']): string {
  switch (status) {
    case 'deployed':
      return 'badge-deployed';
    case 'failed':
      return 'badge-failed';
    case 'pendingInstall':
    case 'pendingUpgrade':
    case 'pendingRollback':
      return 'badge-pending';
    default:
      return 'badge-unknown';
  }
}

function statusLabel(status: HelmRelease['status']): string {
  return t(`helm.status.${status}`);
}

function formatUpdated(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}
</script>

<template>
  <div class="helm-table-wrapper">
    <!-- Header -->
    <div
      class="ht-header"
      role="row"
    >
      <div class="ht-th col-name">{{ t('helm.colName') }}</div>
      <div class="ht-th col-namespace">{{ t('helm.colNamespace') }}</div>
      <div class="ht-th col-chart">{{ t('helm.colChart') }}</div>
      <div class="ht-th col-version">{{ t('helm.colVersion') }}</div>
      <div class="ht-th col-status">{{ t('helm.colStatus') }}</div>
      <div class="ht-th col-revision">{{ t('helm.colRevision') }}</div>
      <div class="ht-th col-updated">{{ t('helm.colUpdated') }}</div>
      <div class="ht-th col-actions" />
    </div>

    <!-- Body -->
    <div
      ref="parentRef"
      class="ht-body"
      role="list"
      :aria-label="t('helm.tableAriaLabel')"
    >
      <!-- Loading / Empty states -->
      <div
        v-if="loading"
        class="ht-status"
      >
        {{ t('helm.loading') }}
      </div>
      <div
        v-else-if="releases.length === 0"
        class="ht-status"
      >
        {{ t('helm.noReleases') }}
      </div>

      <template v-else>
        <div :style="{ height: `${totalSize}px`, position: 'relative' }">
          <div
            v-for="vr in items"
            :key="releases[vr.index].name + '/' + releases[vr.index].namespace"
            class="ht-row"
            role="listitem"
            :style="{ height: `${vr.size}px`, transform: `translateY(${vr.start}px)` }"
          >
            <div class="ht-td col-name">{{ releases[vr.index].name }}</div>
            <div class="ht-td col-namespace">{{ releases[vr.index].namespace }}</div>
            <div class="ht-td col-chart">{{ releases[vr.index].chart }}</div>
            <div class="ht-td col-version">{{ releases[vr.index].chartVersion }}</div>
            <div class="ht-td col-status">
              <span :class="['status-badge', statusClass(releases[vr.index].status)]">
                {{ statusLabel(releases[vr.index].status) }}
              </span>
            </div>
            <div class="ht-td col-revision">{{ releases[vr.index].revision }}</div>
            <div class="ht-td col-updated">{{ formatUpdated(releases[vr.index].updated) }}</div>
            <div class="ht-td col-actions">
              <button
                class="action-btn"
                :aria-label="t('helm.uninstall')"
                @click.stop="emit('uninstall', releases[vr.index])"
              >
                {{ t('helm.uninstall') }}
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.helm-table-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.ht-header {
  display: flex;
  background: var(--color-bg-elevated);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
  user-select: none;
}

.ht-th {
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
}

.ht-body {
  flex: 1;
  overflow-y: auto;
  overflow-x: auto;
}

.ht-status {
  padding: var(--space-6) var(--space-4);
  color: var(--color-text-secondary);
  text-align: center;
}

.ht-row {
  display: flex;
  align-items: center;
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  border-bottom: 1px solid var(--color-border-subtle);
  transition: background 80ms ease;
}

.ht-row:hover {
  background: var(--color-bg-hover);
}

.ht-td {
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
.col-name      { width: 160px; }
.col-namespace { width: 120px; }
.col-chart     { width: 160px; }
.col-version   { width: 90px; }
.col-status    { width: 100px; }
.col-revision  { width: 70px; }
.col-updated   { flex: 1; min-width: 140px; }
.col-actions   { width: 80px; justify-content: flex-end; }

/* Status badges */
.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 3px;
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.badge-deployed {
  background: var(--color-success-subtle, rgba(34,197,94,0.12));
  color: var(--color-success, #22c55e);
}

.badge-failed {
  background: var(--color-error-subtle, rgba(239,68,68,0.12));
  color: var(--color-error, #ef4444);
}

.badge-pending {
  background: var(--color-warning-subtle, rgba(234,179,8,0.12));
  color: var(--color-warning, #eab308);
}

.badge-unknown {
  background: var(--color-bg-subtle, rgba(107,114,128,0.12));
  color: var(--color-text-secondary);
}

/* Action button */
.action-btn {
  font-size: var(--font-size-xs);
  padding: 2px 8px;
  border: 1px solid var(--color-border);
  border-radius: 3px;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background 80ms ease, color 80ms ease;
}

.action-btn:hover {
  background: var(--color-error-subtle, rgba(239,68,68,0.12));
  color: var(--color-error, #ef4444);
  border-color: var(--color-error, #ef4444);
}
</style>
