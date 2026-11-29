<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../../stores/cluster';
import ClusterCard from './ClusterCard.vue';
import ClusterHelpDialog from './ClusterHelpDialog.vue';

/**
 * Shown on cluster screens when clusters are registered but the active one
 * is not connected. Lists the clusters so one can be connected in place.
 */
const { t } = useI18n();
const store = useClusterStore();
const helpOpen = ref(false);
const titleId = useId();

/** Active cluster first, then the rest in their saved order. */
const orderedClusters = computed(() => {
  const active = store.activeCluster;
  if (!active) return store.clusters;
  return [active, ...store.clusters.filter((c) => c.id !== active.id)];
});

const title = computed(() =>
  store.activeStatus.type === 'Connecting'
    ? t('activeCluster.connectingTitle', { name: store.activeCluster?.name ?? '' })
    : t('activeCluster.connectTitle'),
);
</script>

<template>
  <section
    class="cluster-connect"
    :aria-labelledby="titleId"
  >
    <h3
      :id="titleId"
      class="cluster-connect-title"
    >
      {{ title }}
    </h3>
    <p class="cluster-connect-desc">
      {{ t('activeCluster.connectDesc') }}
    </p>
    <div class="cluster-connect-cards">
      <ClusterCard
        v-for="cluster in orderedClusters"
        :key="cluster.id"
        :cluster="cluster"
      />
    </div>
    <button
      class="btn-help"
      type="button"
      :aria-label="t('clusterGuide.helpAria')"
      @click="helpOpen = true"
    >
      ? {{ t('clusterGuide.help') }}
    </button>
    <ClusterHelpDialog
      :open="helpOpen"
      @close="helpOpen = false"
    />
  </section>
</template>

<style scoped>
.cluster-connect {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: var(--space-6) auto;
  max-width: 640px;
}

.cluster-connect-title {
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text-primary);
}

.cluster-connect-desc {
  font-size: var(--font-size-sm);
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.cluster-connect-cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.btn-help {
  align-self: flex-start;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.btn-help:hover {
  background: var(--color-bg-hover);
}
</style>
