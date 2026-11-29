<script setup lang="ts">
import { onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../../stores/cluster';
import ClusterRequiredNotice from './ClusterRequiredNotice.vue';
import ClusterConnectNotice from './ClusterConnectNotice.vue';

/**
 * Renders its slot only when the active cluster is connected.
 * - No cluster registered: registration notice.
 * - Clusters registered but the active one is not connected: connect notice.
 * The wrapped screen never mounts in those cases, so it makes no cluster API
 * calls. If the cluster list itself fails to load, the error is shown.
 */
const { t } = useI18n();
const store = useClusterStore();

onMounted(() => {
  void store.ensureLoaded();
});
</script>

<template>
  <p
    v-if="store.loadState === 'idle' || store.loadState === 'loading'"
    class="cluster-gate-msg"
    role="status"
  >
    {{ t('clusterGuide.checking') }}
  </p>
  <p
    v-else-if="store.loadState === 'error'"
    class="cluster-gate-msg error"
    role="alert"
  >
    {{ store.errorMessage }}
  </p>
  <div
    v-else-if="store.hasNoClusters"
    class="cluster-gate"
  >
    <ClusterRequiredNotice />
  </div>
  <div
    v-else-if="!store.connectedActiveId"
    class="cluster-gate"
  >
    <ClusterConnectNotice />
  </div>
  <slot
    v-else
    :cluster-id="store.connectedActiveId"
  />
</template>

<style scoped>
.cluster-gate {
  padding: var(--space-6);
}

.cluster-gate-msg {
  padding: var(--space-6);
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}

.cluster-gate-msg.error {
  color: var(--color-error);
}
</style>
