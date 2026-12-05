<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { stringify } from 'yaml';
import type { ResourceObject, ResourceRef } from '../../api/resource';
import { deleteResources } from '../../api/mutate';
import { useApplyFlow } from '../../features/mutations/useApplyFlow';
import { YamlEditor } from '../../features/editor';
import {
  ConfirmApplyDialog,
  ConfirmDeleteDialog,
} from '../../features/mutations';
import type { PropagationPolicy } from '../../api/mutate';
import PodLogsDialog from '../../features/logs/PodLogsDialog.vue';
import { openResourceWindow } from '../../features/resource-window';
import { useResizableWidth } from '../../composables/useResizableWidth';

const props = withDefaults(defineProps<{
  resource: ResourceObject;
  resourceRef: ResourceRef;
  /**
   * Shown alone in its own window: fills it, has no resize edge or
   * "new window" button, and offers a refresh button instead.
   */
  standalone?: boolean;
  /** Error from the parent, e.g. a failed refresh. */
  error?: string | null;
}>(), {
  standalone: false,
  error: null,
});

const emit = defineEmits<{
  close: [];
  applied: [];
  deleted: [];
  refresh: [];
}>();

const { t } = useI18n();

type Tab = 'overview' | 'edit';
const activeTab = ref<Tab>('overview');

const yamlContent = ref('');
const deleteVisible = ref(false);
const deleteLoading = ref(false);
const deleteError = ref<string | null>(null);

const applyFlow = useApplyFlow();

/** Width the table keeps when the panel is dragged wide. */
const MIN_TABLE_WIDTH = 240;
const panelEl = ref<HTMLElement | null>(null);
const resize = useResizableWidth({
  storageKey: 'kide:detail-panel-width',
  defaultWidth: 420,
  minWidth: 300,
  maxWidth: 1600,
  measureMaxWidth: () => {
    const parent = panelEl.value?.parentElement;
    return parent ? parent.clientWidth - MIN_TABLE_WIDTH : null;
  },
});
const panelStyle = computed(() => (props.standalone ? undefined : { width: `${resize.width.value}px` }));

const windowError = ref<string | null>(null);
async function openInWindow() {
  windowError.value = null;
  try {
    await openResourceWindow(props.resourceRef);
  } catch (e) {
    windowError.value = e instanceof Error ? e.message : String(e);
  }
}

const isPod = computed(() => props.resourceRef.group === '' && props.resourceRef.kind === 'Pod');
const logsOpen = ref(false);

const ageLabel = computed(() => {
  if (!props.resource.creationTimestamp) return '—';
  const ms = Date.now() - new Date(props.resource.creationTimestamp).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
});

const formatted = computed(() => {
  try {
    return JSON.stringify(JSON.parse(props.resource.rawJson), null, 2);
  } catch {
    return props.resource.rawJson;
  }
});

/** YAML as last loaded; editor content that differs from it holds the user's edits. */
let pristineYaml = '';

function initYaml() {
  let text: string;
  try {
    text = stringify(JSON.parse(props.resource.rawJson));
  } catch {
    text = props.resource.rawJson;
  }
  yamlContent.value = text;
  pristineYaml = text;
}

watch(() => props.resource, (next, prev) => {
  const sameObject = !!prev && prev.uid === next.uid;
  // A newer copy of the same object (live update, refresh) must not discard edits.
  if (!sameObject || yamlContent.value === pristineYaml) initYaml();
  // Another resource starts on the overview; an update keeps the current tab.
  if (!sameObject) activeTab.value = 'overview';
}, { immediate: true });

watch(() => applyFlow.succeeded.value, (v) => {
  if (!v) return;
  // Applied: the edits are on the cluster, so the next update may replace them.
  pristineYaml = yamlContent.value;
  emit('applied');
});

async function handleApply() {
  await applyFlow.preview(props.resourceRef, yamlContent.value);
}

async function handleDelete() {
  deleteVisible.value = true;
}

async function confirmDelete(policy: PropagationPolicy) {
  deleteLoading.value = true;
  deleteError.value = null;
  try {
    await deleteResources([props.resourceRef], policy);
    deleteVisible.value = false;
    emit('deleted');
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : String(e);
  } finally {
    deleteLoading.value = false;
  }
}
</script>

<template>
  <aside
    ref="panelEl"
    :class="['detail-panel', { 'detail-panel--standalone': standalone, 'detail-panel--dragging': resize.dragging.value }]"
    :style="panelStyle"
    :aria-label="t('resource.detail.panelLabel')"
  >
    <div
      v-if="!standalone"
      class="detail-resize"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      :aria-label="t('resource.detail.resize')"
      :aria-valuenow="resize.width.value"
      aria-valuemin="300"
      aria-valuemax="1600"
      :title="t('resource.detail.resizeHint')"
      @pointerdown="resize.onPointerDown"
      @dblclick="resize.reset"
      @keydown="resize.onKeydown"
    />
    <header class="detail-header">
      <div class="detail-title-row">
        <span class="detail-kind">{{ resource.name }}</span>
        <button
          v-if="isPod"
          class="detail-logs"
          type="button"
          @click="logsOpen = true"
        >
          {{ t('resource.detail.viewLogs') }}
        </button>
        <button
          v-if="standalone"
          class="detail-logs"
          type="button"
          @click="emit('refresh')"
        >
          {{ t('resource.detail.refresh') }}
        </button>
        <button
          v-else
          class="detail-logs"
          type="button"
          :title="t('resource.detail.openWindowHint')"
          @click="openInWindow"
        >
          {{ t('resource.detail.openWindow') }}
        </button>
        <button
          class="detail-close"
          type="button"
          :aria-label="standalone ? t('resource.window.closeWindow') : t('resource.detail.close')"
          @click="emit('close')"
        >
          ✕
        </button>
      </div>
      <dl class="detail-meta">
        <div
          v-if="resource.namespace"
          class="detail-meta-row"
        >
          <dt>{{ t('resource.colNamespace') }}</dt>
          <dd>{{ resource.namespace }}</dd>
        </div>
        <div class="detail-meta-row">
          <dt>{{ t('resource.colAge') }}</dt>
          <dd>{{ ageLabel }}</dd>
        </div>
      </dl>

      <div class="detail-tabs">
        <button
          :class="['tab-btn', { 'tab-btn--active': activeTab === 'overview' }]"
          @click="activeTab = 'overview'"
        >
          {{ t('resource.detail.tabOverview') }}
        </button>
        <button
          :class="['tab-btn', { 'tab-btn--active': activeTab === 'edit' }]"
          @click="activeTab = 'edit'"
        >
          {{ t('resource.detail.tabEdit') }}
        </button>
      </div>
    </header>

    <div
      v-if="windowError || error"
      class="detail-error detail-error--banner"
      role="alert"
    >
      {{ windowError ?? error }}
    </div>

    <!-- Overview tab -->
    <div v-if="activeTab === 'overview'" class="detail-body">
      <div class="detail-labels-section">
        <div
          v-if="resource.labels.length"
          class="detail-labels"
        >
          <span
            v-for="lbl in resource.labels"
            :key="lbl.key"
            class="detail-label-chip"
          >{{ lbl.key }}={{ lbl.value }}</span>
        </div>
        <p
          v-else
          class="detail-no-labels"
        >
          {{ t('resource.detail.noLabel') }}
        </p>
      </div>
      <pre
        class="detail-json"
        tabindex="0"
      >{{ formatted }}</pre>
    </div>

    <!-- Edit tab -->
    <div v-else class="detail-body detail-body--edit">
      <div v-if="applyFlow.error.value" class="detail-error" role="alert">
        {{ applyFlow.error.value }}
      </div>
      <div v-if="deleteError" class="detail-error" role="alert">
        {{ deleteError }}
      </div>

      <YamlEditor
        v-model="yamlContent"
        min-height="300px"
        class="detail-yaml-editor"
      />

      <div class="detail-actions">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="applyFlow.previewing.value || applyFlow.applying.value"
          @click="handleApply"
        >
          {{ applyFlow.previewing.value ? t('resource.detail.applying') : t('resource.detail.apply') }}
        </button>
        <button
          type="button"
          class="btn btn-danger"
          :disabled="deleteLoading"
          @click="handleDelete"
        >
          {{ t('resource.detail.delete') }}
        </button>
      </div>
    </div>

    <PodLogsDialog
      v-if="isPod"
      :open="logsOpen"
      :cluster-id="resourceRef.clusterId"
      :namespace="resource.namespace ?? ''"
      :pod-name="resource.name"
      :raw-json="resource.rawJson"
      @close="logsOpen = false"
    />

    <ConfirmApplyDialog
      :visible="applyFlow.dialogVisible.value"
      :entries="applyFlow.entries.value"
      :has-conflict="applyFlow.hasConflict.value"
      :loading="applyFlow.applying.value"
      @confirm="applyFlow.confirm"
      @cancel="applyFlow.cancel"
    />

    <ConfirmDeleteDialog
      :visible="deleteVisible"
      :resource-names="[resource.name]"
      :loading="deleteLoading"
      @confirm="confirmDelete"
      @cancel="deleteVisible = false"
    />
  </aside>
</template>

<style scoped>
.detail-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 420px;
  min-width: 300px;
  /* Keep the table usable when the window shrinks below the remembered width. */
  max-width: calc(100% - 240px);
  height: 100%;
  border-left: 1px solid var(--color-border);
  background: var(--color-bg-primary);
  overflow: hidden;
  flex-shrink: 0;
}

.detail-panel--standalone {
  flex: 1;
  width: auto;
  min-width: 0;
  max-width: none;
  border-left: none;
}

.detail-panel--dragging {
  user-select: none;
}

.detail-resize {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 1;
  width: 6px;
  cursor: col-resize;
  touch-action: none;
}

.detail-resize:hover,
.detail-panel--dragging .detail-resize {
  background: var(--color-accent);
  opacity: 0.5;
}

.detail-resize:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.detail-header {
  padding: var(--space-3) var(--space-4) 0;
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.detail-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-2);
}

.detail-kind {
  margin-right: auto;
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  word-break: break-all;
}

.detail-logs {
  flex-shrink: 0;
  margin-left: var(--space-2);
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-primary);
  font-size: var(--font-size-xs);
  cursor: pointer;
}

.detail-logs:hover {
  border-color: var(--color-accent);
}

.detail-close {
  flex-shrink: 0;
  margin-left: var(--space-2);
  padding: var(--space-1) var(--space-2);
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: var(--font-size-sm);
  line-height: 1;
}

.detail-close:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.detail-close:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: 0 0 var(--space-2);
}

.detail-meta-row {
  display: flex;
  gap: var(--space-1);
  font-size: var(--font-size-xs);
}

.detail-meta-row dt {
  color: var(--color-text-secondary);
}

.detail-meta-row dd {
  color: var(--color-text-primary);
  margin: 0;
}

.detail-tabs {
  display: flex;
  gap: 0;
  margin: 0 calc(var(--space-4) * -1);
  padding: 0 var(--space-4);
}

.tab-btn {
  padding: var(--space-2) var(--space-3);
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  transition: color 0.15s;
}

.tab-btn:hover {
  color: var(--color-text-primary);
}

.tab-btn--active {
  color: var(--color-accent);
  border-bottom-color: var(--color-accent);
}

.tab-btn:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.detail-labels-section {
  margin-bottom: var(--space-3);
}

.detail-labels {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.detail-label-chip {
  display: inline-block;
  padding: 1px var(--space-2);
  border-radius: var(--radius-full, 9999px);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-family: var(--font-family-mono, monospace);
}

.detail-no-labels {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted, var(--color-text-secondary));
}

.detail-body {
  flex: 1;
  overflow: auto;
  padding: var(--space-3) var(--space-4);
}

.detail-body--edit {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.detail-json {
  margin: 0;
  font-family: var(--font-family-mono, monospace);
  font-size: var(--font-size-xs);
  line-height: 1.6;
  color: var(--color-text-primary);
  white-space: pre;
  tab-size: 2;
  outline: none;
}

.detail-yaml-editor {
  flex: 1;
  min-height: 300px;
}

.detail-actions {
  display: flex;
  gap: var(--space-2);
  flex-shrink: 0;
}

.detail-error--banner {
  margin: var(--space-2) var(--space-4) 0;
  flex-shrink: 0;
}

.detail-error {
  background: var(--p-red-50, #fff5f5);
  color: var(--p-red-700, #b91c1c);
  border: 1px solid var(--p-red-200, #fecaca);
  border-radius: 4px;
  padding: 0.4rem 0.75rem;
  font-size: var(--font-size-sm);
}

.btn {
  padding: 0.4rem 1rem;
  border-radius: 5px;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: var(--font-size-sm);
  font-weight: 500;
  font-family: var(--font-family);
  transition: opacity 0.15s;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--color-accent, #2563eb);
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.88;
}

.btn-danger {
  background: var(--p-red-500, #ef4444);
  color: #fff;
}

.btn-danger:hover:not(:disabled) {
  opacity: 0.88;
}
</style>
