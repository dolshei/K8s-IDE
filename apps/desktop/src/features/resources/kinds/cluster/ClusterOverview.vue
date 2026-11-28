<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResourceStore } from '../../../../stores/resources';
import type { ResourceObject } from '../../../../api/resource';
import { namespaceStatus, nodeStatus } from './status';
import { ageLabel } from '../utils';
import type { ClusterKind } from './types';

const { t } = useI18n();
const store = useResourceStore();

const CLUSTER_KINDS: ClusterKind[] = ['Namespace', 'Node'];

interface ClusterRow {
  name: string;
  namespace: string | null;
  age: string;
  detail: string;
  statusLabel: string;
  raw: ResourceObject;
}

function rowsForKind(kind: ClusterKind): ClusterRow[] {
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

      if (kind === 'Namespace') {
        const s = namespaceStatus(r.rawJson);
        statusLabel = s.phase;
        detail = '';
      } else if (kind === 'Node') {
        const s = nodeStatus(r.rawJson);
        statusLabel = s.ready ? t('cluster.ready') : t('cluster.notReady');
        detail = `${s.roles.join(',')} · ${s.kubeletVersion}`;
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

interface ClusterSection {
  kind: ClusterKind;
  rows: ClusterRow[];
}

const sections = computed<ClusterSection[]>(() =>
  CLUSTER_KINDS.map((kind) => ({ kind, rows: rowsForKind(kind) })).filter((s) => s.rows.length > 0),
);

function handleRowClick(row: ClusterRow) {
  store.selectResource(row.raw);
}

// ── Node detail panel ─────────────────────────────────────────────────────────
const selectedNodeStatus = computed(() => {
  const r = store.selectedResource;
  if (!r) return null;
  try {
    const obj = JSON.parse(r.rawJson) as { kind?: string };
    if (obj.kind !== 'Node') return null;
  } catch {
    return null;
  }
  return nodeStatus(r.rawJson);
});
</script>

<template>
  <div class="cluster-overview">
    <div class="cluster-header">
      <h2 class="cluster-title">
        {{ t('cluster.overview') }}
      </h2>
    </div>

    <div class="cluster-body">
      <div class="cluster-sections">
        <div
          v-for="section in sections"
          :key="section.kind"
          class="cluster-section"
        >
          <h3 class="section-heading">
            {{ section.kind }}
            <span class="section-count">{{ section.rows.length }}</span>
          </h3>

          <table
            class="cluster-table"
            :aria-label="section.kind"
          >
            <thead>
              <tr>
                <th>{{ t('cluster.colName') }}</th>
                <th>{{ t('cluster.colStatus') }}</th>
                <th>{{ t('cluster.colDetail') }}</th>
                <th>{{ t('cluster.colAge') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.raw.uid"
                class="cluster-row"
                :class="{ selected: store.selectedResource?.uid === row.raw.uid }"
                tabindex="0"
                @click="handleRowClick(row)"
                @keydown.enter="handleRowClick(row)"
                @keydown.space.prevent="handleRowClick(row)"
              >
                <td class="col-name">
                  {{ row.name }}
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
          class="cluster-empty"
        >
          {{ t('cluster.noResources') }}
        </div>

        <div
          v-if="store.loadState === 'loading'"
          class="cluster-loading"
        >
          {{ t('cluster.loading') }}
        </div>
      </div>

      <!-- Node detail panel -->
      <aside
        v-if="store.selectedResource && selectedNodeStatus"
        class="node-detail"
        :aria-label="t('cluster.nodeDetail')"
      >
        <div class="detail-header">
          <span class="detail-title">{{ store.selectedResource.name }}</span>
          <button
            class="detail-close"
            :aria-label="t('resource.detail.close')"
            @click="store.selectResource(null)"
          >
            ✕
          </button>
        </div>

        <div class="node-info">
          <div class="node-info-row">
            <span class="node-info-label">{{ t('cluster.nodeVersion') }}</span>
            <span class="node-info-value">{{ selectedNodeStatus.kubeletVersion }}</span>
          </div>
          <div class="node-info-row">
            <span class="node-info-label">{{ t('cluster.nodeOS') }}</span>
            <span class="node-info-value">{{ selectedNodeStatus.osImage }}</span>
          </div>
          <div
            v-if="selectedNodeStatus.allocatableCpu"
            class="node-info-row"
          >
            <span class="node-info-label">{{ t('cluster.nodeCPU') }}</span>
            <span class="node-info-value">{{ selectedNodeStatus.allocatableCpu }}</span>
          </div>
          <div
            v-if="selectedNodeStatus.allocatableMemory"
            class="node-info-row"
          >
            <span class="node-info-label">{{ t('cluster.nodeMemory') }}</span>
            <span class="node-info-value">{{ selectedNodeStatus.allocatableMemory }}</span>
          </div>
        </div>

        <div class="node-conditions">
          <div class="node-conditions-title">
            {{ t('cluster.nodeConditions') }}
          </div>
          <div
            v-for="cond in selectedNodeStatus.conditions"
            :key="cond.type"
            class="node-condition"
            :class="cond.type === 'Ready' && cond.status === 'True' ? 'condition-ok' : 'condition-info'"
          >
            <span class="condition-type">{{ cond.type }}</span>
            <span class="condition-status">{{ cond.status }}</span>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.cluster-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.cluster-header {
  display: flex;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.cluster-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.cluster-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.cluster-sections {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}

.cluster-section {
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

.cluster-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.cluster-table th {
  text-align: left;
  padding: var(--space-1) var(--space-3);
  font-weight: 500;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
}

.cluster-row {
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
  outline: none;
}

.cluster-row:hover,
.cluster-row:focus {
  background: var(--color-bg-hover, var(--color-bg-elevated));
}

.cluster-row.selected {
  background: var(--color-bg-selected, var(--color-bg-elevated));
}

.cluster-row td {
  padding: var(--space-1) var(--space-3);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
}

.cluster-empty,
.cluster-loading {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-8);
}

/* Node detail panel */
.node-detail {
  width: 280px;
  flex-shrink: 0;
  border-left: 1px solid var(--color-border);
  overflow-y: auto;
  background: var(--color-bg-elevated);
}

.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.detail-title {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-close {
  background: none;
  border: none;
  color: var(--color-text-secondary);
  cursor: pointer;
  padding: var(--space-1);
  font-size: var(--font-size-sm);
  line-height: 1;
  flex-shrink: 0;
}

.detail-close:hover {
  color: var(--color-text-primary);
}

.node-info {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.node-info-row {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-1);
}

.node-info-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  flex-shrink: 0;
}

.node-info-value {
  font-size: var(--font-size-xs);
  color: var(--color-text-primary);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-conditions {
  padding: var(--space-3) var(--space-4);
}

.node-conditions-title {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: var(--space-2);
}

.node-condition {
  display: flex;
  justify-content: space-between;
  padding: var(--space-1) 0;
  font-size: var(--font-size-xs);
}

.condition-type {
  color: var(--color-text-primary);
}

.condition-status {
  color: var(--color-text-secondary);
}

.condition-ok .condition-type {
  color: var(--color-success, #22c55e);
}
</style>
