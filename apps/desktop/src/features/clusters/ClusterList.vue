<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useClusterStore } from '../../stores/cluster';
import ClusterCard from './ClusterCard.vue';

const { t } = useI18n();
const store = useClusterStore();

const showImport = ref(false);
const importPath = ref('');
const importError = ref<string | null>(null);
const importing = ref(false);

onMounted(() => {
  if (store.loadState === 'idle') store.fetchClusters();
});

async function doImport() {
  if (!importPath.value.trim()) return;
  importing.value = true;
  importError.value = null;
  try {
    await store.importKubeconfig(importPath.value.trim(), null);
    importPath.value = '';
    showImport.value = false;
  } catch (err) {
    importError.value = err instanceof Error ? err.message : String(err);
  } finally {
    importing.value = false;
  }
}
</script>

<template>
  <section class="cluster-list">
    <div class="cluster-list-header">
      <h3 class="section-title">
        {{ t('nav.clusters') }}
      </h3>
      <button
        class="btn-add"
        @click="showImport = !showImport"
      >
        + {{ t('cluster.addCluster') }}
      </button>
    </div>

    <!-- Import form -->
    <div
      v-if="showImport"
      class="import-form"
    >
      <input
        v-model="importPath"
        class="import-input"
        :placeholder="t('cluster.kubeconfigPathHint')"
        type="text"
        @keydown.enter="doImport"
      >
      <button
        class="btn-import"
        :disabled="importing || !importPath.trim()"
        @click="doImport"
      >
        {{ importing ? t('cluster.importing') : t('cluster.import') }}
      </button>
      <p
        v-if="importError"
        class="import-error"
      >
        {{ importError }}
      </p>
    </div>

    <!-- Loading / error -->
    <p
      v-if="store.loadState === 'loading'"
      class="status-msg"
    >
      {{ t('cluster.loading') }}
    </p>
    <p
      v-else-if="store.loadState === 'error'"
      class="status-msg error"
    >
      {{ store.errorMessage }}
    </p>

    <!-- Empty state -->
    <p
      v-else-if="store.clusters.length === 0"
      class="status-msg"
    >
      {{ t('cluster.noCluster') }}
    </p>

    <!-- Cluster cards -->
    <div
      v-else
      class="cards"
    >
      <ClusterCard
        v-for="cluster in store.clusters"
        :key="cluster.id"
        :cluster="cluster"
      />
    </div>
  </section>
</template>

<style scoped>
.cluster-list {
  margin-bottom: var(--space-6);
}

.cluster-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-3);
}

.section-title {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.btn-add {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background 0.15s;
}

.btn-add:hover {
  background: var(--color-bg-hover);
}

.import-form {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: var(--space-4);
  padding: var(--space-3);
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg-hover);
}

.import-input {
  flex: 1;
  min-width: 200px;
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  font-family: var(--font-mono);
}

.import-input:focus {
  outline: none;
  border-color: var(--color-accent);
}

.btn-import {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
  border: none;
  background: var(--color-accent);
  color: #fff;
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: opacity 0.15s;
}

.btn-import:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.import-error {
  width: 100%;
  font-size: var(--font-size-xs);
  color: var(--color-error);
  margin: 0;
}

.status-msg {
  color: var(--color-text-secondary);
  font-size: var(--font-size-base);
}

.status-msg.error {
  color: var(--color-error);
}

.cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
</style>
