<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../stores/cluster';
import { usePodStore } from '../stores/pod';
import ClusterList from '../features/clusters/ClusterList.vue';
import { clusterApi } from '../api';
import type { ClusterStatusChanged } from '../api/cluster';
import type { Event } from '@tauri-apps/api/event';

const { t } = useI18n();
const clusterStore = useClusterStore();
const podStore = usePodStore();

let unlistenStatus: (() => void) | null = null;

onMounted(async () => {
  podStore.fetchPods(null);
  unlistenStatus = await clusterApi.clusterEvents.statusChanged.listen(
    (event: Event<ClusterStatusChanged>) => {
      clusterStore.handleStatusChanged(event.payload.id, event.payload.status);
    },
  );
});

onUnmounted(() => {
  if (unlistenStatus) unlistenStatus();
});
</script>

<template>
  <div class="clusters-view">
    <h2>{{ t('nav.clusters') }}</h2>

    <ClusterList />

    <!-- Pod list -->
    <section class="pod-section">
      <h3 class="section-title">
        {{ t('pod.title') }}
      </h3>

      <p
        v-if="podStore.loadState === 'loading'"
        class="status-msg"
      >
        {{ t('pod.loading') }}
      </p>

      <p
        v-else-if="podStore.loadState === 'error'"
        class="status-msg error"
      >
        {{ t('pod.loadError') }}: {{ podStore.errorMessage }}
      </p>

      <p
        v-else-if="podStore.loadState === 'loaded' && podStore.pods.length === 0"
        class="status-msg"
      >
        {{ t('pod.noPods') }}
      </p>

      <table
        v-else-if="podStore.pods.length > 0"
        class="pod-table"
        role="table"
        :aria-label="t('pod.title')"
      >
        <thead>
          <tr>
            <th>{{ t('pod.colName') }}</th>
            <th>{{ t('pod.colNamespace') }}</th>
            <th>{{ t('pod.colPhase') }}</th>
            <th>{{ t('pod.colReady') }}</th>
            <th>{{ t('pod.colRestarts') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="pod in podStore.pods"
            :key="`${pod.namespace}/${pod.name}`"
          >
            <td class="pod-name">
              {{ pod.name }}
            </td>
            <td>{{ pod.namespace }}</td>
            <td>
              <span :class="['phase-badge', `phase-${pod.phase.toLowerCase()}`]">
                {{ pod.phase }}
              </span>
            </td>
            <td>{{ pod.ready }}/{{ pod.total }}</td>
            <td>{{ pod.restarts }}</td>
          </tr>
        </tbody>
      </table>
    </section>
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

.pod-section {
  margin-top: var(--space-4);
}

.section-title {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  margin-bottom: var(--space-3);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.status-msg {
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}

.status-msg.error {
  color: var(--color-error);
}

.pod-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-base);
}

.pod-table th {
  text-align: left;
  padding: var(--space-2) var(--space-3);
  color: var(--color-text-secondary);
  font-weight: 600;
  font-size: var(--font-size-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  border-bottom: 1px solid var(--color-border);
}

.pod-table td {
  padding: var(--space-2) var(--space-3);
  color: var(--color-text-primary);
  border-bottom: 1px solid var(--color-border-subtle);
}

.pod-table tr:hover td {
  background: var(--color-bg-hover);
}

.pod-name {
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
}

.phase-badge {
  display: inline-block;
  padding: 1px var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: 600;
}

.phase-running {
  background: color-mix(in srgb, var(--color-success) 15%, transparent);
  color: var(--color-success);
}

.phase-pending {
  background: color-mix(in srgb, var(--color-warning) 15%, transparent);
  color: var(--color-warning);
}

.phase-failed,
.phase-crashloopbackoff {
  background: color-mix(in srgb, var(--color-error) 15%, transparent);
  color: var(--color-error);
}

.phase-succeeded {
  background: color-mix(in srgb, var(--color-info) 15%, transparent);
  color: var(--color-info);
}
</style>
