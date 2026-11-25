<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../stores/cluster';

const { t } = useI18n();
const store = useClusterStore();
</script>

<template>
  <div class="clusters-view">
    <h2>{{ t('nav.clusters') }}</h2>
    <p
      v-if="store.clusters.length === 0"
      class="empty"
    >
      {{ t('cluster.noCluster') }}
    </p>
  </div>
</template>

<style scoped>
.clusters-view {
  padding: var(--space-6);
}
.clusters-view h2 {
  font-size: var(--font-size-lg);
  color: var(--color-text-primary);
  margin-bottom: var(--space-4);
}
.empty {
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}
</style>
