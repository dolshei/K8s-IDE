<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DiffEntry } from '../../api/mutate';

const props = defineProps<{
  entries: DiffEntry[];
  hasConflict?: boolean;
}>();

const { t } = useI18n();

type ChangeKind = 'added' | 'modified' | 'removed';

type Row = DiffEntry & { kind: ChangeKind };

const rows = computed<Row[]>(() =>
  props.entries.map((e) => ({
    ...e,
    kind: e.before == null ? 'added' : e.after == null ? 'removed' : 'modified',
  })),
);

function kindLabel(kind: ChangeKind): string {
  return t(`mutations.diff.kind.${kind}`);
}
</script>

<template>
  <div class="diff-table-wrapper">
    <div v-if="hasConflict" class="conflict-banner" role="alert">
      {{ t('mutations.diff.conflictWarning') }}
    </div>

    <div v-if="rows.length === 0" class="diff-empty">
      {{ t('mutations.diff.noChanges') }}
    </div>

    <table v-else class="diff-table" aria-label="Diff">
      <thead>
        <tr>
          <th scope="col">{{ t('mutations.diff.colChange') }}</th>
          <th scope="col">{{ t('mutations.diff.colPath') }}</th>
          <th scope="col">{{ t('mutations.diff.colBefore') }}</th>
          <th scope="col">{{ t('mutations.diff.colAfter') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.path" :class="`diff-row diff-row--${row.kind}`">
          <td class="diff-kind">
            <span :class="`badge badge--${row.kind}`">{{ kindLabel(row.kind) }}</span>
          </td>
          <td class="diff-path">{{ row.path }}</td>
          <td class="diff-value diff-value--before">
            <code v-if="row.before != null">{{ row.before }}</code>
            <span v-else class="diff-nil">—</span>
          </td>
          <td class="diff-value diff-value--after">
            <code v-if="row.after != null">{{ row.after }}</code>
            <span v-else class="diff-nil">—</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.diff-table-wrapper {
  overflow-x: auto;
  font-size: 0.85rem;
}

.conflict-banner {
  background: var(--p-orange-100, #fff3cd);
  color: var(--p-orange-800, #664d03);
  border: 1px solid var(--p-orange-300, #ffda6a);
  border-radius: 4px;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.75rem;
}

.diff-empty {
  color: var(--p-text-muted-color, #6c757d);
  padding: 0.5rem 0;
}

.diff-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: auto;
}

.diff-table th,
.diff-table td {
  padding: 0.3rem 0.5rem;
  border-bottom: 1px solid var(--p-surface-border, #dee2e6);
  text-align: left;
  vertical-align: top;
}

.diff-table thead th {
  font-weight: 600;
  background: var(--p-surface-50, #f8f9fa);
}

.diff-path {
  font-family: monospace;
  word-break: break-all;
}

.diff-value code {
  font-family: monospace;
  background: var(--p-surface-100, #f1f3f5);
  padding: 0.1em 0.3em;
  border-radius: 3px;
}

.diff-nil {
  color: var(--p-text-muted-color, #adb5bd);
}

.diff-row--added { background: var(--p-green-50, #f0fdf4); }
.diff-row--removed { background: var(--p-red-50, #fff5f5); }

.badge {
  display: inline-block;
  padding: 0.15em 0.45em;
  border-radius: 10px;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
}

.badge--added    { background: var(--p-green-100, #dcfce7); color: var(--p-green-700, #15803d); }
.badge--modified { background: var(--p-blue-100, #dbeafe);  color: var(--p-blue-700, #1d4ed8); }
.badge--removed  { background: var(--p-red-100, #fee2e2);   color: var(--p-red-700, #b91c1c); }
</style>
