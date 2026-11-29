<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../../stores/cluster';
import type { ClusterInfo } from '../../api/cluster';

const props = defineProps<{ cluster: ClusterInfo }>();
const { t } = useI18n();
const store = useClusterStore();

const status = computed(() => store.statusOf(props.cluster.id));

const statusLabel = computed(() => {
  switch (status.value.type) {
    case 'Connected':
      return t('cluster.connected');
    case 'Connecting':
      return t('cluster.connecting');
    case 'Error':
      return t('cluster.error');
    default:
      return t('cluster.disconnected');
  }
});

const isConnected = computed(() => status.value.type === 'Connected');
const isConnecting = computed(() => status.value.type === 'Connecting');
/** API server gitVersion already starts with "v" (e.g. v1.30.2); add it only when missing. */
const versionLabel = computed(() => {
  if (status.value.type !== 'Connected') return '';
  const v = status.value.version;
  return v.startsWith('v') ? v : `v${v}`;
});
const isSelected = computed(() => store.activeClusterId === props.cluster.id);

function toggle() {
  if (isConnected.value) {
    store.disconnect(props.cluster.id);
  } else if (!isConnecting.value) {
    store.connect(props.cluster.id);
  }
}
</script>

<template>
  <div
    class="cluster-card"
    :class="{ 'is-active': isSelected }"
    :style="cluster.color ? { '--cluster-color': cluster.color } : {}"
  >
    <div class="cluster-color-bar" />

    <div class="cluster-body">
      <div class="cluster-header">
        <span class="cluster-name">{{ cluster.name }}</span>
        <span :class="['status-badge', `status-${status.type.toLowerCase()}`]">
          {{ statusLabel }}
        </span>
        <span
          v-if="isSelected"
          class="active-badge"
        >
          {{ t('activeCluster.inUse') }}
        </span>
      </div>

      <div class="cluster-meta">
        <span class="meta-item mono">{{ cluster.server }}</span>
        <span class="meta-item">{{ cluster.contextName }}</span>
      </div>

      <div
        v-if="status.type === 'Connected'"
        class="cluster-version"
      >
        {{ versionLabel }}
      </div>

      <div
        v-if="status.type === 'Error'"
        class="cluster-error"
      >
        {{ (status as { type: 'Error'; code: string; message: string }).message }}
      </div>
    </div>

    <div class="cluster-actions">
      <button
        v-if="isConnected && !isSelected"
        class="btn-connect"
        type="button"
        @click="store.selectCluster(cluster.id)"
      >
        {{ t('activeCluster.use') }}
      </button>
      <button
        type="button"
        class="btn-connect"
        :disabled="isConnecting"
        @click="toggle"
      >
        {{ isConnected ? t('cluster.disconnect') : t('cluster.connect') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.cluster-card {
  --cluster-color: var(--color-accent);
  display: flex;
  align-items: stretch;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-surface);
  overflow: hidden;
  transition: box-shadow 0.15s;
}

.cluster-card:hover {
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-text-primary) 8%, transparent);
}

.cluster-card.is-active {
  border-color: var(--cluster-color);
}

.cluster-color-bar {
  width: 4px;
  flex-shrink: 0;
  background: var(--cluster-color);
  opacity: 0.7;
}

.cluster-card.is-active .cluster-color-bar {
  opacity: 1;
}

.cluster-body {
  flex: 1;
  padding: var(--space-3) var(--space-4);
  min-width: 0;
}

.cluster-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-1);
}

.cluster-name {
  font-weight: 600;
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cluster-meta {
  display: flex;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.meta-item {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-item.mono {
  font-family: var(--font-mono);
}

.cluster-version {
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-success);
  font-family: var(--font-mono);
}

.cluster-error {
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-error);
}

.status-badge {
  display: inline-block;
  padding: 1px var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: 600;
  flex-shrink: 0;
}

.active-badge {
  display: inline-block;
  padding: 1px var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: 600;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--color-accent) 15%, transparent);
  color: var(--color-accent);
}

.status-connected {
  background: color-mix(in srgb, var(--color-success) 15%, transparent);
  color: var(--color-success);
}

.status-connecting {
  background: color-mix(in srgb, var(--color-warning) 15%, transparent);
  color: var(--color-warning);
}

.status-error {
  background: color-mix(in srgb, var(--color-error) 15%, transparent);
  color: var(--color-error);
}

.status-disconnected {
  background: var(--color-bg-hover);
  color: var(--color-text-secondary);
}

.cluster-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-3);
}

.btn-connect {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background 0.15s;
  white-space: nowrap;
}

.btn-connect:hover:not(:disabled) {
  background: var(--color-bg-hover);
}

.btn-connect:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
