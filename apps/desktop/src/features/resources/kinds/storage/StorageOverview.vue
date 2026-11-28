<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResourceStore } from '../../../../stores/resources';
import type { ResourceObject } from '../../../../api/resource';
import { pvStatus, pvcStatus, storageClassStatus } from './status';
import { ageLabel } from '../utils';
import type { StorageKind } from './types';

const { t } = useI18n();
const store = useResourceStore();

const STORAGE_KINDS: StorageKind[] = [
  'PersistentVolume',
  'PersistentVolumeClaim',
  'StorageClass',
];

interface StorageRow {
  name: string;
  namespace: string | null;
  age: string;
  detail: string;
  statusLabel: string;
  raw: ResourceObject;
}

function rowsForKind(kind: StorageKind): StorageRow[] {
  return store.rows
    .filter((r) => {
      try {
        const obj = JSON.parse(r.rawJson) as { kind?: string };
        return obj.kind === kind;
      } catch {
        return false;
      }
    })
    .map((r) => {
      let detail = '';
      let statusLabel = '-';

      if (kind === 'PersistentVolume') {
        const s = pvStatus(r.rawJson);
        statusLabel = s.status;
        detail = `${s.capacity} · ${s.accessModes.join(',')} · ${s.reclaimPolicy}`;
      } else if (kind === 'PersistentVolumeClaim') {
        const s = pvcStatus(r.rawJson);
        statusLabel = s.status;
        detail = `${s.capacity} · ${s.accessModes.join(',')}`;
      } else if (kind === 'StorageClass') {
        const s = storageClassStatus(r.rawJson);
        statusLabel = s.isDefault ? t('storage.default') : '-';
        detail = s.provisioner;
      }

      return {
        name: r.name,
        namespace: r.namespace ?? null,
        age: ageLabel(r.creationTimestamp ?? null),
        detail,
        statusLabel,
        raw: r,
      };
    });
}

interface StorageSection {
  kind: StorageKind;
  rows: StorageRow[];
}

const sections = computed<StorageSection[]>(() =>
  STORAGE_KINDS.map((kind) => ({ kind, rows: rowsForKind(kind) })).filter((s) => s.rows.length > 0),
);

function handleRowClick(row: StorageRow) {
  store.selectResource(row.raw);
}
</script>

<template>
  <div class="storage-overview">
    <div class="storage-header">
      <h2 class="storage-title">
        {{ t('storage.title') }}
      </h2>
    </div>

    <div class="storage-body">
      <div class="storage-sections">
        <div
          v-for="section in sections"
          :key="section.kind"
          class="storage-section"
        >
          <h3 class="section-heading">
            {{ section.kind }}
            <span class="section-count">{{ section.rows.length }}</span>
          </h3>

          <table
            class="storage-table"
            :aria-label="section.kind"
          >
            <thead>
              <tr>
                <th>{{ t('storage.colName') }}</th>
                <th>{{ t('storage.colNamespace') }}</th>
                <th>{{ t('storage.colStatus') }}</th>
                <th>{{ t('storage.colDetail') }}</th>
                <th>{{ t('storage.colAge') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.raw.uid"
                class="storage-row"
                :class="{ selected: store.selectedResource?.uid === row.raw.uid }"
                tabindex="0"
                @click="handleRowClick(row)"
                @keydown.enter="handleRowClick(row)"
                @keydown.space.prevent="handleRowClick(row)"
              >
                <td class="col-name">
                  {{ row.name }}
                </td>
                <td class="col-ns">
                  {{ row.namespace ?? '-' }}
                </td>
                <td class="col-status">
                  {{ row.statusLabel }}
                </td>
                <td class="col-detail">
                  {{ row.detail }}
                </td>
                <td class="col-age">
                  {{ row.age }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          v-if="sections.length === 0 && store.loadState !== 'loading'"
          class="storage-empty"
        >
          {{ t('storage.noResources') }}
        </div>

        <div
          v-if="store.loadState === 'loading'"
          class="storage-loading"
        >
          {{ t('storage.loading') }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.storage-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.storage-header {
  display: flex;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.storage-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.storage-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.storage-sections {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}

.storage-section {
  margin-bottom: var(--space-6);
}

.section-heading {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 0 0 var(--space-2) 0;
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.section-count {
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 0 var(--space-2);
  font-size: var(--font-size-xs);
  font-weight: 500;
  color: var(--color-text-secondary);
}

.storage-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.storage-table th {
  text-align: left;
  padding: var(--space-1) var(--space-3);
  font-weight: 500;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
}

.storage-row {
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
  outline: none;
}

.storage-row:hover,
.storage-row:focus {
  background: var(--color-bg-hover, var(--color-bg-elevated));
}

.storage-row.selected {
  background: var(--color-bg-selected, var(--color-bg-elevated));
}

.storage-row td {
  padding: var(--space-1) var(--space-3);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
}

.storage-empty,
.storage-loading {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-8);
}
</style>
