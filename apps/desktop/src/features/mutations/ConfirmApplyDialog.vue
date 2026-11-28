<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DiffEntry } from '../../api/mutate';
import DiffTable from './DiffTable.vue';

const props = defineProps<{
  /** Whether the dialog is visible. */
  visible: boolean;
  /** The diff entries to show. */
  entries: DiffEntry[];
  /** True when the SSA preview detected field-ownership conflicts. */
  hasConflict: boolean;
  /** True while the apply request is in-flight. */
  loading: boolean;
}>();

const emit = defineEmits<{
  /** User confirmed the apply (force = true overrides conflicts). */
  confirm: [force: boolean];
  /** User cancelled. */
  cancel: [];
}>();

const { t } = useI18n();

const addedCount = computed(() => props.entries.filter((e) => e.before == null).length);
const modifiedCount = computed(() => props.entries.filter((e) => e.before != null && e.after != null).length);
const removedCount = computed(() => props.entries.filter((e) => e.after == null).length);

function onConfirm(force: boolean): void {
  emit('confirm', force);
}
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="dialog-backdrop" role="presentation" @click.self="$emit('cancel')">
      <div
        class="dialog"
        role="dialog"
        :aria-label="t('mutations.confirmApply.title')"
        aria-modal="true"
      >
        <header class="dialog-header">
          <h2 class="dialog-title">{{ t('mutations.confirmApply.title') }}</h2>
          <button
            class="dialog-close"
            type="button"
            :aria-label="t('mutations.confirmApply.cancel')"
            @click="$emit('cancel')"
          >
            ✕
          </button>
        </header>

        <div class="dialog-body">
          <p class="summary">
            <span v-if="addedCount" class="summary-item summary-item--added">
              +{{ addedCount }} {{ t('mutations.confirmApply.added') }}
            </span>
            <span v-if="modifiedCount" class="summary-item summary-item--modified">
              ~{{ modifiedCount }} {{ t('mutations.confirmApply.modified') }}
            </span>
            <span v-if="removedCount" class="summary-item summary-item--removed">
              −{{ removedCount }} {{ t('mutations.confirmApply.removed') }}
            </span>
            <span v-if="!entries.length" class="summary-item">
              {{ t('mutations.diff.noChanges') }}
            </span>
          </p>

          <DiffTable :entries="entries" :has-conflict="hasConflict" />
        </div>

        <footer class="dialog-footer">
          <button type="button" class="btn btn-secondary" :disabled="loading" @click="$emit('cancel')">
            {{ t('mutations.confirmApply.cancel') }}
          </button>
          <button
            v-if="hasConflict"
            type="button"
            class="btn btn-warning"
            :disabled="loading"
            @click="onConfirm(true)"
          >
            {{ loading ? t('mutations.confirmApply.applying') : t('mutations.confirmApply.forceApply') }}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="loading"
            @click="onConfirm(false)"
          >
            {{ loading ? t('mutations.confirmApply.applying') : t('mutations.confirmApply.apply') }}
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
  width: min(90vw, 800px);
  max-height: 80vh;
  display: flex;
  flex-direction: column;
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1.25rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-border, #dee2e6);
}

.dialog-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0;
}

.dialog-close {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 1rem;
  color: var(--p-text-muted-color, #6c757d);
  padding: 0.25rem;
  line-height: 1;
  border-radius: 4px;
}

.dialog-close:hover {
  background: var(--p-surface-100, #f1f3f5);
}

.dialog-body {
  padding: 1rem 1.25rem;
  overflow-y: auto;
  flex: 1;
}

.summary {
  margin: 0 0 0.75rem;
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.summary-item {
  font-weight: 600;
  font-size: 0.9rem;
  padding: 0.15em 0.5em;
  border-radius: 10px;
}

.summary-item--added    { background: var(--p-green-100, #dcfce7); color: var(--p-green-700, #15803d); }
.summary-item--modified { background: var(--p-blue-100, #dbeafe);  color: var(--p-blue-700, #1d4ed8); }
.summary-item--removed  { background: var(--p-red-100, #fee2e2);   color: var(--p-red-700, #b91c1c); }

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

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-secondary {
  background: var(--p-surface-100, #f1f3f5);
  border-color: var(--p-surface-border, #dee2e6);
  color: var(--p-text-color, #212529);
}

.btn-primary {
  background: var(--p-primary-500, #3b82f6);
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.88;
}

.btn-warning {
  background: var(--p-orange-500, #f97316);
  color: #fff;
}

.btn-warning:hover:not(:disabled) {
  opacity: 0.88;
}
</style>
