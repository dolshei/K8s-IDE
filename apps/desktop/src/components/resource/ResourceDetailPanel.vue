<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ResourceObject } from '../../api/resource';

const props = defineProps<{
  resource: ResourceObject;
}>();

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();

const formatted = computed(() => {
  try {
    return JSON.stringify(JSON.parse(props.resource.rawJson), null, 2);
  } catch {
    return props.resource.rawJson;
  }
});

const ageLabel = computed(() => {
  if (!props.resource.creationTimestamp) return '—';
  const ms = Date.now() - new Date(props.resource.creationTimestamp).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
});
</script>

<template>
  <aside
    class="detail-panel"
    :aria-label="t('resource.detail.panelLabel')"
  >
    <header class="detail-header">
      <div class="detail-title-row">
        <span class="detail-kind">{{ resource.name }}</span>
        <button
          class="detail-close"
          :aria-label="t('resource.detail.close')"
          @click="emit('close')"
        >
          ✕
        </button>
      </div>
      <dl class="detail-meta">
        <div
          v-if="resource.namespace"
          class="detail-meta-row"
        >
          <dt>{{ t('resource.colNamespace') }}</dt>
          <dd>{{ resource.namespace }}</dd>
        </div>
        <div class="detail-meta-row">
          <dt>{{ t('resource.colAge') }}</dt>
          <dd>{{ ageLabel }}</dd>
        </div>
      </dl>
      <div
        v-if="resource.labels.length"
        class="detail-labels"
      >
        <span
          v-for="lbl in resource.labels"
          :key="lbl.key"
          class="detail-label-chip"
        >{{ lbl.key }}={{ lbl.value }}</span>
      </div>
      <p
        v-else
        class="detail-no-labels"
      >
        {{ t('resource.detail.noLabel') }}
      </p>
    </header>
    <div class="detail-body">
      <pre
        class="detail-json"
        tabindex="0"
      >{{ formatted }}</pre>
    </div>
  </aside>
</template>

<style scoped>
.detail-panel {
  display: flex;
  flex-direction: column;
  width: 420px;
  min-width: 300px;
  max-width: 600px;
  height: 100%;
  border-left: 1px solid var(--color-border);
  background: var(--color-bg-primary);
  overflow: hidden;
  flex-shrink: 0;
}

.detail-header {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.detail-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-2);
}

.detail-kind {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  word-break: break-all;
}

.detail-close {
  flex-shrink: 0;
  margin-left: var(--space-2);
  padding: var(--space-1) var(--space-2);
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: var(--font-size-sm);
  line-height: 1;
}

.detail-close:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.detail-close:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: 0 0 var(--space-2);
}

.detail-meta-row {
  display: flex;
  gap: var(--space-1);
  font-size: var(--font-size-xs);
}

.detail-meta-row dt {
  color: var(--color-text-secondary);
}

.detail-meta-row dd {
  color: var(--color-text-primary);
  margin: 0;
}

.detail-labels {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.detail-label-chip {
  display: inline-block;
  padding: 1px var(--space-2);
  border-radius: var(--radius-full, 9999px);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-family: var(--font-family-mono, monospace);
}

.detail-no-labels {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted, var(--color-text-secondary));
}

.detail-body {
  flex: 1;
  overflow: auto;
  padding: var(--space-3) var(--space-4);
}

.detail-json {
  margin: 0;
  font-family: var(--font-family-mono, monospace);
  font-size: var(--font-size-xs);
  line-height: 1.6;
  color: var(--color-text-primary);
  white-space: pre;
  tab-size: 2;
  outline: none;
}
</style>
