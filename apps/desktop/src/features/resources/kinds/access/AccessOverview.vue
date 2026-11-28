<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResourceStore } from '../../../../stores/resources';
import type { ResourceObject } from '../../../../api/resource';
import {
  serviceAccountStatus,
  roleStatus,
  clusterRoleStatus,
  roleBindingStatus,
  clusterRoleBindingStatus,
} from './status';
import { ageLabel } from '../utils';
import type { AccessKind } from './types';

const { t } = useI18n();
const store = useResourceStore();

const ACCESS_KINDS: AccessKind[] = [
  'ServiceAccount',
  'Role',
  'ClusterRole',
  'RoleBinding',
  'ClusterRoleBinding',
];

interface AccessRow {
  name: string;
  namespace: string | null;
  age: string;
  detail: string;
  raw: ResourceObject;
}

function rowsForKind(kind: AccessKind): AccessRow[] {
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

      if (kind === 'ServiceAccount') {
        const s = serviceAccountStatus(r.rawJson);
        detail = `${s.secretCount} secrets`;
      } else if (kind === 'Role') {
        const s = roleStatus(r.rawJson);
        detail = `${s.ruleCount} rules`;
      } else if (kind === 'ClusterRole') {
        const s = clusterRoleStatus(r.rawJson);
        detail = `${s.ruleCount} rules`;
      } else if (kind === 'RoleBinding') {
        const s = roleBindingStatus(r.rawJson);
        detail = `→ ${s.roleKind}/${s.roleName} (${s.subjects.length} subjects)`;
      } else if (kind === 'ClusterRoleBinding') {
        const s = clusterRoleBindingStatus(r.rawJson);
        detail = `→ ${s.roleKind}/${s.roleName} (${s.subjects.length} subjects)`;
      }

      return {
        name: r.name,
        namespace: r.namespace ?? null,
        age: ageLabel(r.creationTimestamp ?? null),
        detail,
        raw: r,
      };
    });
}

interface AccessSection {
  kind: AccessKind;
  rows: AccessRow[];
}

const sections = computed<AccessSection[]>(() =>
  ACCESS_KINDS.map((kind) => ({ kind, rows: rowsForKind(kind) })).filter((s) => s.rows.length > 0),
);

function handleRowClick(row: AccessRow) {
  store.selectResource(row.raw);
}
</script>

<template>
  <div class="access-overview">
    <div class="access-header">
      <h2 class="access-title">
        {{ t('access.title') }}
      </h2>
    </div>

    <div class="access-body">
      <div class="access-sections">
        <div
          v-for="section in sections"
          :key="section.kind"
          class="access-section"
        >
          <h3 class="section-heading">
            {{ section.kind }}
            <span class="section-count">{{ section.rows.length }}</span>
          </h3>

          <table
            class="access-table"
            :aria-label="section.kind"
          >
            <thead>
              <tr>
                <th>{{ t('access.colName') }}</th>
                <th>{{ t('access.colNamespace') }}</th>
                <th>{{ t('access.colDetail') }}</th>
                <th>{{ t('access.colAge') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.raw.uid"
                class="access-row"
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
          class="access-empty"
        >
          {{ t('access.noResources') }}
        </div>

        <div
          v-if="store.loadState === 'loading'"
          class="access-loading"
        >
          {{ t('access.loading') }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.access-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.access-header {
  display: flex;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.access-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.access-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.access-sections {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}

.access-section {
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

.access-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.access-table th {
  text-align: left;
  padding: var(--space-1) var(--space-3);
  font-weight: 500;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
}

.access-row {
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
  outline: none;
}

.access-row:hover,
.access-row:focus {
  background: var(--color-bg-hover, var(--color-bg-elevated));
}

.access-row.selected {
  background: var(--color-bg-selected, var(--color-bg-elevated));
}

.access-row td {
  padding: var(--space-1) var(--space-3);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 260px;
}

.access-empty,
.access-loading {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-8);
}
</style>
