<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { PortForwardInfo, PortForwardStatus } from '../../api/portforward';

defineProps<{
  sessions: PortForwardInfo[];
}>();

const emit = defineEmits<{
  stop: [id: string];
}>();

const { t } = useI18n();

function statusClass(status: PortForwardStatus): string {
  if (status === 'active') return 'status-active';
  if (status === 'connecting') return 'status-connecting';
  if (status === 'stopped') return 'status-stopped';
  return 'status-error';
}

function statusLabel(status: PortForwardStatus): string {
  if (status === 'active') return t('portforward.statusActive');
  if (status === 'connecting') return t('portforward.statusConnecting');
  if (status === 'stopped') return t('portforward.statusStopped');
  return t('portforward.statusError');
}

function targetLabel(session: PortForwardInfo): string {
  const { target } = session.params;
  return `${target.type}/${target.namespace}/${target.name}`;
}
</script>

<template>
  <div class="pf-table-wrapper">
    <div
      class="pf-header"
      role="row"
    >
      <div class="pf-th col-target">{{ t('portforward.colTarget') }}</div>
      <div class="pf-th col-local">{{ t('portforward.colLocalPort') }}</div>
      <div class="pf-th col-remote">{{ t('portforward.colRemotePort') }}</div>
      <div class="pf-th col-status">{{ t('portforward.colStatus') }}</div>
      <div class="pf-th col-actions">{{ t('portforward.colActions') }}</div>
    </div>

    <div
      class="pf-body"
      role="list"
      :aria-label="t('portforward.tableAriaLabel')"
    >
      <div
        v-if="sessions.length === 0"
        class="pf-empty"
      >
        {{ t('portforward.noSessions') }}
      </div>

      <div
        v-for="session in sessions"
        :key="session.id"
        class="pf-row"
        :class="statusClass(session.status)"
        role="listitem"
      >
        <div class="pf-td col-target">{{ targetLabel(session) }}</div>
        <div class="pf-td col-local">{{ session.params.localPort }}</div>
        <div class="pf-td col-remote">{{ session.params.remotePort }}</div>
        <div class="pf-td col-status">
          <span :class="['status-badge', statusClass(session.status)]">
            {{ statusLabel(session.status) }}
          </span>
        </div>
        <div class="pf-td col-actions">
          <button
            class="stop-btn"
            :aria-label="t('portforward.stopSession')"
            @click="emit('stop', session.id)"
          >
            {{ t('portforward.stop') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pf-table-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.pf-header {
  display: flex;
  background: var(--color-bg-elevated);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
  user-select: none;
}

.pf-th {
  padding: 0 var(--space-3);
  height: 28px;
  display: flex;
  align-items: center;
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
  overflow: hidden;
  flex-shrink: 0;
}

.pf-body {
  flex: 1;
  overflow-y: auto;
}

.pf-empty {
  padding: var(--space-6) var(--space-4);
  color: var(--color-text-secondary);
  text-align: center;
}

.pf-row {
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--color-border-subtle);
  transition: background 80ms ease;
  min-height: 36px;
}

.pf-row:hover {
  background: var(--color-bg-hover);
}

.pf-td {
  padding: 0 var(--space-3);
  display: flex;
  align-items: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
  min-height: 36px;
}

/* Column widths */
.col-target  { flex: 1; min-width: 200px; }
.col-local   { width: 90px; }
.col-remote  { width: 90px; }
.col-status  { width: 110px; }
.col-actions { width: 80px; }

/* Status badges */
.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 3px;
  font-size: var(--font-size-xs);
  font-weight: 500;
}

.status-badge.status-active {
  background: var(--color-success-subtle, rgba(34,197,94,0.12));
  color: var(--color-success, #22c55e);
}

.status-badge.status-connecting {
  background: var(--color-info-subtle, rgba(59,104,216,0.12));
  color: var(--color-info, #3b68d8);
}

.status-badge.status-stopped {
  background: var(--color-bg-subtle, rgba(107,114,128,0.08));
  color: var(--color-text-secondary);
}

.status-badge.status-error {
  background: var(--color-error-subtle, rgba(239,68,68,0.12));
  color: var(--color-error, #ef4444);
}

.stop-btn {
  font-size: var(--font-size-xs);
  font-family: var(--font-family);
  color: var(--color-error, #ef4444);
  background: transparent;
  border: 1px solid var(--color-error, #ef4444);
  border-radius: var(--radius-sm);
  padding: 2px var(--space-2);
  cursor: pointer;
  transition: background 80ms ease;
}

.stop-btn:hover {
  background: var(--color-error-subtle, rgba(239,68,68,0.08));
}
</style>
