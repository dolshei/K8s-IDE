<script setup lang="ts">
import { onMounted, onUnmounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useActiveClusterId } from '../composables/useActiveClusterId';
import { useHelmStore } from '../stores/helm';
import { useNavigationStore, NamespaceFilter } from '../features/navigation';
import { HelmReleasesTable } from '../features/helm';
import type { HelmRelease } from '../api/helm';

const { t } = useI18n();
const helmStore = useHelmStore();
const navStore = useNavigationStore();

const clusterId = useActiveClusterId();

const selectedNamespaces = computed(
  () => navStore.selectedNamespacesByCluster[clusterId.value] ?? [],
);

const availableNamespaces = computed<string[]>(() => {
  const nsSet = new Set<string>();
  for (const r of helmStore.releases) {
    if (r.namespace) nsSet.add(r.namespace);
  }
  return Array.from(nsSet).sort();
});

const filteredReleases = computed<HelmRelease[]>(() => {
  if (selectedNamespaces.value.length === 0) return helmStore.releases;
  return helmStore.releases.filter((r) => selectedNamespaces.value.includes(r.namespace));
});

async function refresh() {
  await helmStore.load(clusterId.value, null);
}

async function handleUninstall(release: HelmRelease) {
  if (!confirm(t('helm.confirmUninstall', { name: release.name }))) return;
  try {
    await helmStore.uninstall(release.namespace, release.name);
  } catch (err) {
    console.error('helm uninstall failed', err);
  }
}

onMounted(() => {
  helmStore.load(clusterId.value, null);
});

onUnmounted(() => {
  helmStore.clear();
});
</script>

<template>
  <div class="helm-view">
    <!-- Toolbar -->
    <div class="helm-toolbar">
      <h1 class="helm-title">{{ t('helm.title') }}</h1>
      <NamespaceFilter
        :cluster-id="clusterId"
        :available-namespaces="availableNamespaces"
      />
      <button
        class="refresh-btn"
        :aria-label="t('helm.refresh')"
        :disabled="helmStore.loadState === 'loading'"
        @click="refresh"
      >
        {{ t('helm.refresh') }}
      </button>
    </div>

    <!-- Error banner -->
    <div
      v-if="helmStore.loadState === 'error'"
      class="helm-error"
      role="alert"
    >
      {{ helmStore.errorMessage }}
    </div>

    <!-- Releases table -->
    <div class="helm-content">
      <HelmReleasesTable
        :releases="filteredReleases"
        :loading="helmStore.loadState === 'loading'"
        @uninstall="handleUninstall"
      />
    </div>
  </div>
</template>

<style scoped>
.helm-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.helm-toolbar {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.helm-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.refresh-btn {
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

.refresh-btn:hover:not(:disabled) {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.refresh-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.helm-error {
  padding: var(--space-2) var(--space-4);
  background: var(--color-error-subtle, rgba(239,68,68,0.12));
  color: var(--color-error, #ef4444);
  font-size: var(--font-size-sm);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.helm-content {
  flex: 1;
  overflow: hidden;
}
</style>
