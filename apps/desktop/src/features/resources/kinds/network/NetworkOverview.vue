<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResourceStore } from '../../../../stores/resources';
import type { ResourceObject } from '../../../../api/resource';
import {
  serviceStatus,
  ingressStatus,
  networkPolicyStatus,
  endpointsStatus,
} from './status';
import { ageLabel } from '../utils';
import type { NetworkKind } from './types';

const { t } = useI18n();
const store = useResourceStore();

const NETWORK_KINDS: NetworkKind[] = [
  'Service',
  'Ingress',
  'NetworkPolicy',
  'Endpoints',
];

interface NetworkRow {
  name: string;
  namespace: string | null;
  age: string;
  detail: string;
  statusLabel: string;
  raw: ResourceObject;
}

function rowsForKind(kind: NetworkKind): NetworkRow[] {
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

      if (kind === 'Service') {
        const s = serviceStatus(r.rawJson);
        statusLabel = s.type;
        detail = s.clusterIP + (s.externalIP ? ` → ${s.externalIP}` : '');
      } else if (kind === 'Ingress') {
        const s = ingressStatus(r.rawJson);
        statusLabel = s.ingressClass ?? '-';
        detail = s.hosts.join(', ') || '*';
      } else if (kind === 'NetworkPolicy') {
        const s = networkPolicyStatus(r.rawJson);
        statusLabel = s.policyTypes.join('/') || '-';
        detail = s.podSelector;
      } else if (kind === 'Endpoints') {
        const s = endpointsStatus(r.rawJson);
        statusLabel = `${s.readyAddresses} ready`;
        detail = s.notReadyAddresses > 0 ? `${s.notReadyAddresses} not ready` : '';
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

interface NetworkSection {
  kind: NetworkKind;
  rows: NetworkRow[];
}

const sections = computed<NetworkSection[]>(() =>
  NETWORK_KINDS.map((kind) => ({ kind, rows: rowsForKind(kind) })).filter((s) => s.rows.length > 0),
);

function handleRowClick(row: NetworkRow) {
  store.selectResource(row.raw);
}
</script>

<template>
  <div class="network-overview">
    <div class="network-header">
      <h2 class="network-title">
        {{ t('network.title') }}
      </h2>
    </div>

    <div class="network-body">
      <div class="network-sections">
        <div
          v-for="section in sections"
          :key="section.kind"
          class="network-section"
        >
          <h3 class="section-heading">
            {{ section.kind }}
            <span class="section-count">{{ section.rows.length }}</span>
          </h3>

          <table
            class="network-table"
            :aria-label="section.kind"
          >
            <thead>
              <tr>
                <th>{{ t('network.colName') }}</th>
                <th>{{ t('network.colNamespace') }}</th>
                <th>{{ t('network.colType') }}</th>
                <th>{{ t('network.colDetail') }}</th>
                <th>{{ t('network.colAge') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.raw.uid"
                class="network-row"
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
                <td class="col-type">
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
          class="network-empty"
        >
          {{ t('network.noResources') }}
        </div>

        <div
          v-if="store.loadState === 'loading'"
          class="network-loading"
        >
          {{ t('network.loading') }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.network-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.network-header {
  display: flex;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.network-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.network-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.network-sections {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}

.network-section {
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

.network-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.network-table th {
  text-align: left;
  padding: var(--space-1) var(--space-3);
  font-weight: 500;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
}

.network-row {
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
  outline: none;
}

.network-row:hover,
.network-row:focus {
  background: var(--color-bg-hover, var(--color-bg-elevated));
}

.network-row.selected {
  background: var(--color-bg-selected, var(--color-bg-elevated));
}

.network-row td {
  padding: var(--space-1) var(--space-3);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
}

.network-empty,
.network-loading {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-8);
}
</style>
