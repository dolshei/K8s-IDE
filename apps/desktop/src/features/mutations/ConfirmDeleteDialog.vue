<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { PropagationPolicy } from '../../api/mutate';

const props = defineProps<{
  visible: boolean;
  resourceNames: string[];
  loading: boolean;
}>();

const emit = defineEmits<{
  confirm: [policy: PropagationPolicy];
  cancel: [];
}>();

const { t } = useI18n();
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="dialog-backdrop" role="presentation" @click.self="$emit('cancel')">
      <div
        class="dialog"
        role="dialog"
        :aria-label="t('mutations.confirmDelete.title')"
        aria-modal="true"
      >
        <header class="dialog-header">
          <h2 class="dialog-title">{{ t('mutations.confirmDelete.title') }}</h2>
        </header>

        <div class="dialog-body">
          <p>{{ t('mutations.confirmDelete.message', { count: resourceNames.length }) }}</p>
          <ul v-if="resourceNames.length <= 10" class="resource-list">
            <li v-for="name in resourceNames" :key="name">{{ name }}</li>
          </ul>
        </div>

        <footer class="dialog-footer">
          <button type="button" class="btn btn-secondary" :disabled="loading" @click="$emit('cancel')">
            {{ t('mutations.confirmDelete.cancel') }}
          </button>
          <button
            type="button"
            class="btn btn-danger"
            :disabled="loading"
            @click="emit('confirm', 'Background')"
          >
            {{ loading ? t('mutations.confirmDelete.deleting') : t('mutations.confirmDelete.delete') }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.dialog {
  background: var(--p-surface-0, #fff);
  border-radius: 8px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
  width: min(90vw, 480px);
  display: flex;
  flex-direction: column;
}

.dialog-header {
  padding: 1rem 1.25rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-border, #dee2e6);
}

.dialog-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0;
}

.dialog-body {
  padding: 1rem 1.25rem;
}

.resource-list {
  margin: 0.5rem 0 0;
  padding-left: 1.5rem;
  font-family: monospace;
  font-size: 0.85rem;
}

.dialog-footer {
  padding: 0.75rem 1.25rem;
  border-top: 1px solid var(--p-surface-border, #dee2e6);
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.btn {
  padding: 0.4rem 1rem;
  border-radius: 5px;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 500;
  transition: opacity 0.15s;
}

.btn:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-secondary {
  background: var(--p-surface-100, #f1f3f5);
  border-color: var(--p-surface-border, #dee2e6);
  color: var(--p-text-color, #212529);
}

.btn-danger {
  background: var(--p-red-500, #ef4444);
  color: #fff;
}

.btn-danger:hover:not(:disabled) { opacity: 0.88; }
</style>
