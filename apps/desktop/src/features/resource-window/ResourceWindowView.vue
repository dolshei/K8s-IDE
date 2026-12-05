<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { windowApi } from '../../api';
import type { ResourceObject, ResourceRef } from '../../api/resource';
import ResourceDetailPanel from '../../components/resource/ResourceDetailPanel.vue';
import { useWatchCache } from '../../composables/useWatchCache';
import { findWatchedResource } from './params';

/**
 * Body of a standalone resource window: the detail panel for one resource,
 * filling the window. It watches the resource's namespace on the cluster the
 * main window had active when the window was opened (the same watch the list
 * uses), so the overview stays live and a deletion shows up here.
 */
const props = defineProps<{
  resourceRef: ResourceRef;
}>();

const { t } = useI18n();

/** No first list within this time usually means the cluster is not connected. */
const SYNC_TIMEOUT_MS = 15_000;

const watchCache = useWatchCache();
const live = computed(() => findWatchedResource(watchCache.rows.value, props.resourceRef));

/** Last copy seen, kept on screen while a refresh re-lists. */
const current = ref<ResourceObject | null>(null);
const deleted = ref(false);
const failed = ref(false);
const errorMessage = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

type State = 'loading' | 'loaded' | 'missing' | 'deleted' | 'error';
const state = computed<State>(() => {
  if (deleted.value) return 'deleted';
  if (current.value) return 'loaded';
  if (failed.value) return 'error';
  if (watchCache.state.value === 'live') return 'missing';
  return 'loading';
});

watch([live, () => watchCache.state.value], ([obj, cacheState]) => {
  if (obj) {
    current.value = obj;
    deleted.value = false;
  } else if (cacheState === 'live' && current.value) {
    // Listed and no longer there: it was deleted.
    current.value = null;
    deleted.value = true;
  }
});

function clearTimer() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

async function load() {
  clearTimer();
  failed.value = false;
  errorMessage.value = null;
  if (!current.value) deleted.value = false;
  try {
    await watchCache.start({ ...props.resourceRef, name: null });
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
    failed.value = true;
    return;
  }
  timer = setTimeout(() => {
    timer = null;
    if (watchCache.state.value !== 'live') {
      failed.value = true;
      errorMessage.value = current.value ? t('resource.window.loadFailed') : null;
    }
  }, SYNC_TIMEOUT_MS);
}

function close() {
  void windowApi.closeCurrentWindow();
}

onMounted(load);
onBeforeUnmount(clearTimer);
</script>

<template>
  <div class="resource-window">
    <ResourceDetailPanel
      v-if="state === 'loaded' && current"
      :resource="current"
      :resource-ref="resourceRef"
      :error="errorMessage"
      standalone
      @refresh="load"
      @close="close"
    />
    <div
      v-else
      class="resource-window-msg"
      :role="state === 'error' ? 'alert' : 'status'"
    >
      <p class="resource-window-title">
        {{ resourceRef.kind }} {{ resourceRef.namespace ? `${resourceRef.namespace}/` : '' }}{{ resourceRef.name }}
      </p>
      <p v-if="state === 'loading'">
        {{ t('resource.window.loading') }}
      </p>
      <p v-else-if="state === 'missing'">
        {{ t('resource.window.missing') }}
      </p>
      <p v-else-if="state === 'deleted'">
        {{ t('resource.window.deleted') }}
      </p>
      <template v-else-if="state === 'error'">
        <p>{{ t('resource.window.loadFailed') }}</p>
        <p
          v-if="errorMessage"
          class="resource-window-error"
        >
          {{ errorMessage }}
        </p>
      </template>
      <div class="resource-window-actions">
        <button
          v-if="state !== 'loading'"
          type="button"
          class="resource-window-btn"
          @click="load"
        >
          {{ t('resource.detail.refresh') }}
        </button>
        <button
          type="button"
          class="resource-window-btn"
          @click="close"
        >
          {{ t('resource.window.closeWindow') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.resource-window {
  display: flex;
  height: 100%;
  background: var(--color-bg-surface);
}

.resource-window-msg {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-6);
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}

.resource-window-title {
  color: var(--color-text-primary);
  font-weight: 600;
  word-break: break-all;
}

.resource-window-error {
  color: var(--color-error);
  font-size: var(--font-size-sm);
  white-space: pre-wrap;
}

.resource-window-actions {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.resource-window-btn {
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  cursor: pointer;
}

.resource-window-btn:hover {
  border-color: var(--color-accent);
}

.resource-window-btn:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
