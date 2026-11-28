<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useResourceStore } from '../../../../stores/resources';
import type { ResourceObject } from '../../../../api/resource';
import {
  configMapStatus,
  secretStatus,
  secretRevealedValues,
  resourceQuotaStatus,
  limitRangeStatus,
  hpaStatus,
  pdbStatus,
} from './status';
import { ageLabel } from '../utils';
import type { ConfigKind } from './types';

const { t } = useI18n();
const store = useResourceStore();

const CONFIG_KINDS: ConfigKind[] = [
  'ConfigMap',
  'Secret',
  'ResourceQuota',
  'LimitRange',
  'HorizontalPodAutoscaler',
  'PodDisruptionBudget',
];

interface ConfigRow {
  name: string;
  namespace: string | null;
  age: string;
  detail: string;
  statusLabel: string;
  raw: ResourceObject;
}

function rowsForKind(kind: ConfigKind): ConfigRow[] {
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

      if (kind === 'ConfigMap') {
        const s = configMapStatus(r.rawJson);
        detail = `${s.dataKeys.length + s.binaryDataKeys.length} keys`;
        statusLabel = '-';
      } else if (kind === 'Secret') {
        const s = secretStatus(r.rawJson);
        detail = `${s.dataKeys.length} keys`;
        statusLabel = s.type;
      } else if (kind === 'ResourceQuota') {
        const s = resourceQuotaStatus(r.rawJson);
        const usedCount = Object.keys(s.used).length;
        detail = `${usedCount}/${Object.keys(s.hard).length} quotas`;
        statusLabel = '-';
      } else if (kind === 'LimitRange') {
        const s = limitRangeStatus(r.rawJson);
        detail = `${s.limits.length} limits`;
        statusLabel = '-';
      } else if (kind === 'HorizontalPodAutoscaler') {
        const s = hpaStatus(r.rawJson);
        statusLabel = `${s.currentReplicas}/${s.maxReplicas}`;
        detail = s.scaleTargetRef;
      } else if (kind === 'PodDisruptionBudget') {
        const s = pdbStatus(r.rawJson);
        statusLabel = `${s.disruptionsAllowed} allowed`;
        detail = s.minAvailable ? `minAvailable: ${s.minAvailable}` : `maxUnavailable: ${s.maxUnavailable ?? '-'}`;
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

interface ConfigSection {
  kind: ConfigKind;
  rows: ConfigRow[];
}

const sections = computed<ConfigSection[]>(() =>
  CONFIG_KINDS.map((kind) => ({ kind, rows: rowsForKind(kind) })).filter((s) => s.rows.length > 0),
);

function handleRowClick(row: ConfigRow) {
  store.selectResource(row.raw);
}

// ── Secret reveal state ───────────────────────────────────────────────────────
const revealedSecretUids = ref<Set<string>>(new Set());

function isSecretRevealed(uid: string): boolean {
  return revealedSecretUids.value.has(uid);
}

function toggleSecretReveal(uid: string) {
  const next = new Set(revealedSecretUids.value);
  if (next.has(uid)) {
    next.delete(uid);
  } else {
    next.add(uid);
  }
  revealedSecretUids.value = next;
}

function getSecretValues(raw: ResourceObject): Record<string, string> {
  return secretRevealedValues(raw.rawJson);
}

const selectedSecretKeys = computed(() => {
  const r = store.selectedResource;
  if (!r) return [];
  try {
    const obj = JSON.parse(r.rawJson) as { kind?: string };
    if (obj.kind !== 'Secret') return [];
  } catch {
    return [];
  }
  const s = secretStatus(r.rawJson);
  return s.dataKeys;
});
</script>

<template>
  <div class="config-overview">
    <div class="config-header">
      <h2 class="config-title">
        {{ t('config.title') }}
      </h2>
    </div>

    <div class="config-body">
      <div class="config-sections">
        <div
          v-for="section in sections"
          :key="section.kind"
          class="config-section"
        >
          <h3 class="section-heading">
            {{ section.kind }}
            <span class="section-count">{{ section.rows.length }}</span>
          </h3>

          <table
            class="config-table"
            :aria-label="section.kind"
          >
            <thead>
              <tr>
                <th>{{ t('config.colName') }}</th>
                <th>{{ t('config.colNamespace') }}</th>
                <th>{{ t('config.colType') }}</th>
                <th>{{ t('config.colDetail') }}</th>
                <th>{{ t('config.colAge') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :key="row.raw.uid"
                class="config-row"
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
          class="config-empty"
        >
          {{ t('config.noResources') }}
        </div>

        <div
          v-if="store.loadState === 'loading'"
          class="config-loading"
        >
          {{ t('config.loading') }}
        </div>
      </div>

      <!-- Secret detail panel -->
      <aside
        v-if="store.selectedResource && selectedSecretKeys.length > 0"
        class="secret-detail"
        :aria-label="t('config.secretDetail')"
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

        <div class="secret-actions">
          <button
            class="reveal-btn"
            @click="toggleSecretReveal(store.selectedResource!.uid)"
          >
            {{
              isSecretRevealed(store.selectedResource.uid)
                ? t('config.secretHide')
                : t('config.secretReveal')
            }}
          </button>
        </div>

        <div class="secret-entries">
          <div
            v-for="key in selectedSecretKeys"
            :key="key"
            class="secret-entry"
          >
            <div class="secret-key">
              {{ key }}
            </div>
            <div class="secret-value">
              <span v-if="isSecretRevealed(store.selectedResource!.uid)">
                {{ getSecretValues(store.selectedResource!)[key] ?? '' }}
              </span>
              <span
                v-else
                class="secret-masked"
                :aria-label="t('config.secretMasked')"
              >••••••</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.config-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.config-header {
  display: flex;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.config-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.config-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.config-sections {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4);
}

.config-section {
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

.config-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--font-size-sm);
}

.config-table th {
  text-align: left;
  padding: var(--space-1) var(--space-3);
  font-weight: 500;
  color: var(--color-text-secondary);
  border-bottom: 1px solid var(--color-border);
  font-size: var(--font-size-xs);
}

.config-row {
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
  outline: none;
}

.config-row:hover,
.config-row:focus {
  background: var(--color-bg-hover, var(--color-bg-elevated));
}

.config-row.selected {
  background: var(--color-bg-selected, var(--color-bg-elevated));
}

.config-row td {
  padding: var(--space-1) var(--space-3);
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
}

.config-empty,
.config-loading {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-8);
}

/* Secret detail panel */
.secret-detail {
  width: 320px;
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

.secret-actions {
  padding: var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.reveal-btn {
  font-size: var(--font-size-xs);
  font-family: var(--font-family);
  color: var(--color-accent, #3b82f6);
  background: none;
  border: 1px solid var(--color-accent, #3b82f6);
  border-radius: var(--radius-sm);
  padding: var(--space-1) var(--space-3);
  cursor: pointer;
}

.reveal-btn:hover {
  background: var(--color-bg-hover, var(--color-bg-base));
}

.secret-entries {
  padding: var(--space-2) var(--space-4);
}

.secret-entry {
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--color-border-subtle, var(--color-border));
}

.secret-key {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: var(--space-1);
}

.secret-value {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  font-family: var(--font-mono, monospace);
  word-break: break-all;
}

.secret-masked {
  color: var(--color-text-disabled, var(--color-text-secondary));
  letter-spacing: 0.1em;
}
</style>
