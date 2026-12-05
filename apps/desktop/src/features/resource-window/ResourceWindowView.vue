<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { resourceApi, windowApi } from '../../api';
import type { ResourceObject, ResourceRef } from '../../api/resource';
import ResourceDetailPanel from '../../components/resource/ResourceDetailPanel.vue';

/**
 * Body of a standalone resource window: the detail panel for one resource,
 * filling the window. It reads the resource straight from the cluster the
 * main window had active when the window was opened.
 */
const props = defineProps<{
  resourceRef: ResourceRef;
}>();

const { t } = useI18n();

type State = 'loading' | 'loaded' | 'missing' | 'deleted' | 'error';
const state = ref<State>('loading');
const resource = ref<ResourceObject | null>(null);
const errorMessage = ref<string | null>(null);

async function load() {
  if (!resource.value) state.value = 'loading';
  errorMessage.value = null;
  try {
    const obj = await resourceApi.getResource(props.resourceRef);
    resource.value = obj;
    state.value = obj ? 'loaded' : 'missing';
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : String(err);
    if (!resource.value) state.value = 'error';
  }
}

function handleDeleted() {
  resource.value = null;
  state.value = 'deleted';
}

function close() {
  void windowApi.closeCurrentWindow();
}

onMounted(load);
</script>

<template>
  <div class="resource-window">
    <ResourceDetailPanel
      v-if="state === 'loaded' && resource"
      :resource="resource"
      :resource-ref="resourceRef"
      :error="errorMessage"
      standalone
      @refresh="load"
      @applied="load"
      @close="close"
      @deleted="handleDeleted"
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
        <p class="resource-window-error">
          {{ errorMessage }}
        </p>
      </template>
      <div class="resource-window-actions">
        <button
          v-if="state !== 'loading' && state !== 'deleted'"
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
