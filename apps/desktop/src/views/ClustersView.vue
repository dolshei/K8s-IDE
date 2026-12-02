<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePodStore } from '../stores/pod';
import { useClusterStore } from '../stores/cluster';
import ClusterList from '../features/clusters/ClusterList.vue';
import ClusterHelpDialog from '../features/clusters/ClusterHelpDialog.vue';
import PodLogsDialog from '../features/logs/PodLogsDialog.vue';

const { t } = useI18n();
const podStore = usePodStore();
const clusterStore = useClusterStore();
const helpOpen = ref(false);

// Pod whose log dialog is open (clicking a pod name opens it).
const logPod = ref<{ namespace: string; name: string } | null>(null);
const logPodRawJson = computed(() =>
  logPod.value ? (podStore.podObject(logPod.value.namespace, logPod.value.name)?.rawJson ?? null) : null,
);

function openLogs(namespace: string, name: string) {
  logPod.value = { namespace, name };
}

// Pods are listed only for the active cluster while it is connected.
// ClusterList loads the cluster list on mount.
watch(
  () => clusterStore.connectedActiveId,
  (id) => {
    if (id) void podStore.watchCluster(id);
    else void podStore.clear();
    logPod.value = null;
  },
  { immediate: true },
);

onUnmounted(() => {
  void podStore.clear();
});
</script>

<template>
  <div class="clusters-view">
    <h2>{{ t('nav.clusters') }}</h2>

    <ClusterList />

    <!-- Pod list -->
    <section
      v-if="clusterStore.hasClusters"
      class="pod-section"
    >
      <h3 class="section-title">
        {{ t('pod.title') }}
        <template v-if="clusterStore.connectedActiveId && clusterStore.activeCluster">
          · {{ clusterStore.activeCluster.name }}
        </template>
      </h3>

      <p
        v-if="!clusterStore.connectedActiveId"
        class="status-msg"
      >
        {{ t('activeCluster.podsNeedConnection') }}
      </p>

      <p
        v-else-if="podStore.loadState === 'loading'"
        class="status-msg"
      >
        {{ t('pod.loading') }}
      </p>

      <div
        v-else-if="podStore.loadState === 'error'"
        class="pod-error"
        role="alert"
      >
        <p class="status-msg error">
          {{ t('pod.loadError') }}
        </p>
        <p class="status-msg">
          {{ t('clusterGuide.podLoadHint') }}
          <button
            class="link-btn"
            type="button"
            :aria-label="t('clusterGuide.helpAria')"
            @click="helpOpen = true"
          >
            {{ t('clusterGuide.help') }}
          </button>
        </p>
        <details
          v-if="podStore.errorMessage"
          class="error-details"
        >
          <summary>{{ t('clusterGuide.errorDetails') }}</summary>
          <pre>{{ podStore.errorMessage }}</pre>
        </details>
      </div>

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
              <button
                type="button"
                class="pod-name-btn"
                :aria-label="t('podLogs.open', { pod: pod.name })"
                @click="openLogs(pod.namespace, pod.name)"
              >
                {{ pod.name }}
              </button>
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

    <ClusterHelpDialog
      :open="helpOpen"
      @close="helpOpen = false"
    />

    <PodLogsDialog
      :open="logPod !== null"
      :cluster-id="clusterStore.connectedActiveId"
      :namespace="logPod?.namespace ?? ''"
      :pod-name="logPod?.name ?? ''"
      :raw-json="logPodRawJson"
      @close="logPod = null"
    />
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

.pod-error {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.link-btn {
  margin-left: var(--space-1);
  padding: 0;
  border: none;
  background: none;
  color: var(--color-accent);
  font-size: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.link-btn:hover {
  color: var(--color-accent-hover);
}

.error-details {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.error-details summary {
  cursor: pointer;
}

.error-details pre {
  margin-top: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-sm);
  background: var(--color-bg-surface);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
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

.pod-name-btn {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-accent);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.pod-name-btn:hover,
.pod-name-btn:focus-visible {
  color: var(--color-accent-hover);
  text-decoration: underline;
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
