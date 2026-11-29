<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useActiveClusterId } from '../composables/useActiveClusterId';
import { usePortForwardStore } from '../stores/portforward';
import { portForwardEvents } from '../api/portforward';
import type { PortForwardParams } from '../api/portforward';
import type { PortForwardStatusChanged } from '@kide/bindings';
import type { Event } from '@tauri-apps/api/event';
import { PortForwardTable, AddPortForwardDialog } from '../features/portforward';

const { t } = useI18n();
const store = usePortForwardStore();

const clusterId = useActiveClusterId();
const showDialog = ref(false);

let unlistenStatus: (() => void) | null = null;

onMounted(async () => {
  await store.load(clusterId.value);
  unlistenStatus = await portForwardEvents.statusChanged.listen(
    (event: Event<PortForwardStatusChanged>) => {
      store.handleStatusChanged(event.payload.id, event.payload.status);
    },
  );
});

onUnmounted(() => {
  if (unlistenStatus) unlistenStatus();
  store.clear();
});

async function handleSubmit(params: PortForwardParams) {
  showDialog.value = false;
  await store.start({ ...params, clusterId: clusterId.value });
}

async function handleStop(id: string) {
  await store.stop(id);
}

async function handleRefresh() {
  await store.load(clusterId.value);
}
</script>

<template>
  <div class="pf-view">
    <div class="pf-toolbar">
      <h1 class="pf-title">{{ t('portforward.title') }}</h1>
      <button
        class="ctrl-btn"
        :aria-label="t('portforward.addSession')"
        @click="showDialog = true"
      >
        {{ t('portforward.addSession') }}
      </button>
      <button
        class="ctrl-btn"
        :aria-label="t('portforward.refresh')"
        @click="handleRefresh"
      >
        {{ t('portforward.refresh') }}
      </button>
    </div>

    <div class="pf-content">
      <PortForwardTable
        :sessions="store.sessions"
        @stop="handleStop"
      />
    </div>

    <AddPortForwardDialog
      v-if="showDialog"
      :cluster-id="clusterId"
      @submit="handleSubmit"
      @cancel="showDialog = false"
    />
  </div>
</template>

<style scoped>
.pf-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.pf-toolbar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.pf-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.ctrl-btn {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-secondary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-1) var(--space-3);
  height: 28px;
  cursor: pointer;
  transition: background 80ms ease;
}

.ctrl-btn:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.pf-content {
  flex: 1;
  overflow: hidden;
}
</style>
