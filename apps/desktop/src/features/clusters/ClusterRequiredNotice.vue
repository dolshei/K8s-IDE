<script setup lang="ts">
import { ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import ClusterHelpDialog from './ClusterHelpDialog.vue';
import { ADD_CLUSTER_QUERY } from './addClusterQuery';

const { t } = useI18n();
const router = useRouter();
const helpOpen = ref(false);
const titleId = useId();

/** Opens the kubeconfig import form on the Clusters screen. */
function goToAddCluster() {
  void router.push({ path: '/clusters', query: { [ADD_CLUSTER_QUERY]: '1' } });
}
</script>

<template>
  <section
    class="cluster-required"
    :aria-labelledby="titleId"
  >
    <div
      class="cluster-required-icon"
      aria-hidden="true"
    >
      ⬡
    </div>
    <h3
      :id="titleId"
      class="cluster-required-title"
    >
      {{ t('clusterGuide.emptyTitle') }}
    </h3>
    <p class="cluster-required-desc">
      {{ t('clusterGuide.emptyDesc') }}
    </p>
    <div class="cluster-required-actions">
      <button
        class="btn-primary"
        type="button"
        @click="goToAddCluster"
      >
        + {{ t('clusterGuide.addCluster') }}
      </button>
      <button
        class="btn-secondary"
        type="button"
        :aria-label="t('clusterGuide.helpAria')"
        @click="helpOpen = true"
      >
        ? {{ t('clusterGuide.help') }}
      </button>
    </div>
    <ClusterHelpDialog
      :open="helpOpen"
      @close="helpOpen = false"
    />
  </section>
</template>

<style scoped>
.cluster-required {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--space-2);
  margin: var(--space-6) auto;
  padding: var(--space-8) var(--space-6);
  max-width: 480px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-bg-surface);
}

.cluster-required-icon {
  font-size: 28px;
  line-height: 1;
  color: var(--color-accent);
}

.cluster-required-title {
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text-primary);
}

.cluster-required-desc {
  font-size: var(--font-size-sm);
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.cluster-required-actions {
  display: flex;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.btn-primary,
.btn-secondary {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background var(--transition-fast), opacity var(--transition-fast);
}

.btn-primary {
  border: 1px solid var(--color-accent);
  background: var(--color-accent);
  color: #fff;
}

.btn-primary:hover {
  background: var(--color-accent-hover);
}

.btn-secondary {
  border: 1px solid var(--color-border);
  background: var(--color-bg-surface);
  color: var(--color-text-primary);
}

.btn-secondary:hover {
  background: var(--color-bg-hover);
}

.btn-primary:focus-visible,
.btn-secondary:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
