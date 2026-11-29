<script setup lang="ts">
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../../stores/cluster';
import ClusterRequiredNotice from './ClusterRequiredNotice.vue';

/**
 * Renders its slot only when at least one cluster is registered.
 * With no cluster, it shows a registration notice instead, so the
 * wrapped screen never mounts and makes no cluster API calls.
 * If the cluster list itself fails to load, the screen is shown as before.
 */
const { t } = useI18n();
const store = useClusterStore();

onMounted(() => {
  void store.ensureLoaded();
});
</script>

<template>
  <div
    v-if="store.hasNoClusters"
    class="cluster-gate"
  >
    <ClusterRequiredNotice />
  </div>
  <p
    v-else-if="store.loadState === 'idle' || store.loadState === 'loading'"
    class="cluster-gate-checking"
    role="status"
  >
    {{ t('clusterGuide.checking') }}
  </p>
  <slot v-else />
</template>

<style scoped>
.cluster-gate {
  padding: var(--space-6);
}

.cluster-gate-checking {
  padding: var(--space-6);
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}
</style>
