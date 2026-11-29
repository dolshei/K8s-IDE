<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { useClusterStore } from '../../stores/cluster';

/**
 * Sidebar block naming the cluster every screen works against.
 * With two or more connected clusters it becomes a switcher.
 */
const { t } = useI18n();
const store = useClusterStore();

onMounted(() => {
  void store.ensureLoaded();
});

const statusKey = computed(() => store.activeStatus.type.toLowerCase());

const statusLabel = computed(() => {
  switch (store.activeStatus.type) {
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

/** Offer switching only between connected clusters. */
const canSwitch = computed(
  () => store.connectedClusters.length > 1 || (store.connectedClusters.length === 1 && !store.connectedActiveId),
);

function onSwitch(e: Event) {
  const id = (e.target as HTMLSelectElement).value;
  if (id) store.selectCluster(id);
}
</script>

<template>
  <div
    v-if="store.hasClusters"
    class="active-cluster"
  >
    <span class="active-label">{{ t('activeCluster.label') }}</span>
    <select
      v-if="canSwitch"
      class="active-select"
      :value="store.connectedActiveId ?? ''"
      :aria-label="t('activeCluster.switch')"
      @change="onSwitch"
    >
      <option
        v-if="!store.connectedActiveId"
        value=""
        disabled
      >
        {{ t('activeCluster.none') }}
      </option>
      <option
        v-for="c in store.connectedClusters"
        :key="c.id"
        :value="c.id"
      >
        {{ c.name }}
      </option>
    </select>
    <RouterLink
      v-else
      to="/clusters"
      class="active-name"
      :title="store.activeCluster?.server ?? ''"
    >
      {{ store.activeCluster?.name ?? t('activeCluster.none') }}
    </RouterLink>
    <span
      v-if="store.activeCluster"
      :class="['active-status', `status-${statusKey}`]"
    >
      <span
        class="dot"
        aria-hidden="true"
      />
      {{ statusLabel }}
    </span>
  </div>
</template>

<style scoped>
.active-cluster {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
}

.active-label {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.active-name {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.active-name:hover,
.active-name:focus-visible {
  color: var(--color-accent);
}

.active-select {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-primary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-1) var(--space-2);
}

.active-status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-text-disabled);
}

.status-connected .dot {
  background: var(--color-success);
}

.status-connecting .dot {
  background: var(--color-warning);
}

.status-error .dot {
  background: var(--color-error);
}
</style>
