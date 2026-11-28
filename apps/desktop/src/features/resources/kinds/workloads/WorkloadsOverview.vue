<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResourceStore } from '../../../../stores/resources';
import type { ResourceObject } from '../../../../api/resource';
import {
  podStatus,
  deploymentStatus,
  statefulSetStatus,
  daemonSetStatus,
  replicaSetStatus,
  jobStatus,
  cronJobStatus,
  containerSpecs,
} from './status';
import type { WorkloadKind } from './types';

const { t } = useI18n();
const store = useResourceStore();

// ── workload categories shown in the overview ─────────────────────────────────

const WORKLOAD_KINDS: WorkloadKind[] = [
  'Pod',
  'Deployment',
  'StatefulSet',
  'DaemonSet',
  'ReplicaSet',
  'Job',
  'CronJob',
];

interface WorkloadRow {
  name: string;
  namespace: string | null;
  age: string;
  statusLabel: string;
  statusClass: string;
  detail: string;
  raw: ResourceObject;
}

function ageLabel(ts: string | null): string {
  if (!ts) return '-';
  const ms = Date.now() - new Date(ts).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function statusClass(reason: string): string {
  if (['Running', 'Succeeded', 'Complete'].includes(reason)) return 'status-ok';
  if (['Pending', 'ContainerCreating', 'PodInitializing'].includes(reason)) return 'status-pending';
  if (['Terminating'].includes(reason)) return 'status-terminating';
  return 'status-error';
}

function rowsForKind(kind: WorkloadKind): WorkloadRow[] {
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
      let statusLabel = '-';
      let detail = '';

      if (kind === 'Pod') {
        const s = podStatus(r.rawJson);
        statusLabel = s.reason;
        detail = `${s.readyContainers}/${s.totalContainers}`;
      } else if (kind === 'Deployment') {
        const s = deploymentStatus(r.rawJson);
        statusLabel = s.ready === s.desired ? t('workload.ready') : t('workload.updating');
        detail = `${s.ready}/${s.desired}`;
      } else if (kind === 'StatefulSet') {
        const s = statefulSetStatus(r.rawJson);
        statusLabel = s.ready === s.desired ? t('workload.ready') : t('workload.updating');
        detail = `${s.ready}/${s.desired}`;
      } else if (kind === 'DaemonSet') {
        const s = daemonSetStatus(r.rawJson);
        statusLabel = s.ready === s.desired ? t('workload.ready') : t('workload.updating');
        detail = `${s.ready}/${s.desired}`;
      } else if (kind === 'ReplicaSet') {
        const s = replicaSetStatus(r.rawJson);
        statusLabel = s.ready === s.desired ? t('workload.ready') : t('workload.updating');
        detail = `${s.ready}/${s.desired}`;
      } else if (kind === 'Job') {
        const s = jobStatus(r.rawJson);
        statusLabel = s.complete ? t('workload.complete') : s.failed > 0 ? t('workload.failed') : t('workload.active');
        detail = `${s.succeeded}/${s.completions ?? '?'}`;
      } else if (kind === 'CronJob') {
        const s = cronJobStatus(r.rawJson);
        statusLabel = s.suspended ? t('workload.suspended') : t('workload.scheduled');
        detail = s.schedule;
      }

      return {
        name: r.name,
        namespace: r.namespace ?? null,
        age: ageLabel(r.creationTimestamp ?? null),
        statusLabel,
        statusClass: statusClass(statusLabel),
        detail,
        raw: r,
      };
    });
}

// ── grouped sections for the overview ────────────────────────────────────────

interface WorkloadSection {
  kind: WorkloadKind;
  rows: WorkloadRow[];
}

const sections = computed<WorkloadSection[]>(() =>
  WORKLOAD_KINDS.map((kind) => ({ kind, rows: rowsForKind(kind) })).filter((s) => s.rows.length > 0),
);

// ── selected row for detail ───────────────────────────────────────────────────

function handleRowClick(row: WorkloadRow) {
  store.selectResource(row.raw);
}

// ── container details for selected pod ───────────────────────────────────────

const selectedContainers = computed(() => {
  if (!store.selectedResource) return [];
  return containerSpecs(store.selectedResource.rawJson);
});
</script>

<template>
  <div class="workloads-overview">
    <div class="workloads-header">
      <h2 class="workloads-title">
        {{ t('workload.title') }}
      </h2>
    </div>

    <div class="workloads-body">
      <div class="workloads-sections">
        <div
          v-for="section in sections"
          :key="section.kind"
          class="workload-section"
        >
          <h3 class="section-heading">
            {{ section.kind }}
            <span class="section-count">{{ section.rows.length }}</span>
          </h3>

          <table
            class="workload-table"
            :aria-label="section.kind"
          >
            <thead>
              <tr>
                <th>{{ t('workload.colName') }}</th>
                <th>{{ t('workload.colNamespace') }}</th>
                <th>{{ t('workload.colStatus') }}</th>
                <th>{{ t('workload.colDetail') }}</th>
                <th>{{ t('workload.colAge') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.raw.uid"
                class="workload-row"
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
                  <span
                    class="status-badge"
                    :class="row.statusClass"
                  >{{ row.statusLabel }}</span>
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
          class="workloads-empty"
        >
          {{ t('workload.noWorkloads') }}
        </div>

        <div
          v-if="store.loadState === 'loading'"
          class="workloads-loading"
        >
          {{ t('workload.loading') }}
        </div>
      </div>

      <!-- Container detail panel (shown when a Pod is selected) -->
      <aside
        v-if="store.selectedResource && selectedContainers.length > 0"
        class="container-detail"
        :aria-label="t('workload.containerDetail')"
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

        <div
          v-for="c in selectedContainers"
          :key="c.name"
          class="container-card"
        >
          <div class="container-name">
            {{ c.name }}
          </div>
          <div class="container-image">
            {{ c.image }}
          </div>

          <div
            v-if="c.ports.length > 0"
            class="container-ports"
          >
            <span
              v-for="p in c.ports"
              :key="p.containerPort"
              class="port-chip"
            >{{ p.containerPort }}/{{ p.protocol }}</span>
          </div>

          <div class="container-resources">
            <span
              v-if="c.resources.requestsCpu"
              class="res-chip"
            >CPU req: {{ c.resources.requestsCpu }}</span>
            <span
              v-if="c.resources.requestsMemory"
              class="res-chip"
            >Mem req: {{ c.resources.requestsMemory }}</span>
            <span
              v-if="c.resources.limitsCpu"
              class="res-chip"
            >CPU lim: {{ c.resources.limitsCpu }}</span>
            <span
              v-if="c.resources.limitsMemory"
              class="res-chip"
            >Mem lim: {{ c.resources.limitsMemory }}</span>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.workloads-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.workloads-header {
  display: flex;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.workloads-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.workloads-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.workloads-sections {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}

.workload-section {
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

.workload-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.workload-table th {
  text-align: left;
  padding: var(--space-1) var(--space-3);
  font-weight: 500;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
}

.workload-row {
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
  outline: none;
}

.workload-row:hover,
.workload-row:focus {
  background: var(--color-bg-hover, var(--color-bg-elevated));
}

.workload-row.selected {
  background: var(--color-bg-selected, var(--color-bg-elevated));
}

.workload-row td {
  padding: var(--space-1) var(--space-3);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
}

.status-badge {
  display: inline-block;
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.status-ok {
  color: var(--color-success, #22c55e);
}

.status-pending {
  color: var(--color-warning, #f59e0b);
}

.status-terminating {
  color: var(--color-text-secondary);
}

.status-error {
  color: var(--color-error, #ef4444);
}

.workloads-empty,
.workloads-loading {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-8);
}

/* Container detail panel */
.container-detail {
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

.container-card {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.container-name {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: var(--space-1);
}

.container-image {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.container-ports,
.container-resources {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-1);
}

.port-chip,
.res-chip {
  background: var(--color-bg-base, var(--color-bg));
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: 0 var(--space-2);
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  white-space: nowrap;
}
</style>
