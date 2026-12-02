<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useLogsStore } from '../../stores/logs';
import LogViewer from './LogViewer.vue';
import {
  defaultLogContainer,
  logStreamParams,
  podLogContainers,
  type LogMode,
} from './podLogs';

/**
 * Modal log view of one pod: live (follow) stream or the previous container
 * instance's log (`previous=true`), per container.
 */
const props = defineProps<{
  open: boolean;
  clusterId: string | null;
  namespace: string;
  podName: string;
  /** Pod JSON, kept live by the caller so restart counts stay current. */
  rawJson: string | null;
}>();

const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const store = useLogsStore();

const panel = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
let returnFocusTo: HTMLElement | null = null;

const container = ref<string | null>(null);
const mode = ref<LogMode>('live');

const containers = computed(() => (props.rawJson ? podLogContainers(props.rawJson) : []));
const selected = computed(() => containers.value.find((c) => c.name === container.value) ?? null);
const previousAvailable = computed(() => selected.value?.hasPrevious ?? false);

const statusLabel = computed(() => {
  switch (store.state) {
    case 'streaming': return mode.value === 'live' ? t('podLogs.statusLive') : t('podLogs.statusLoading');
    case 'ended':     return mode.value === 'live' ? t('podLogs.statusEnded') : t('podLogs.statusPreviousDone');
    case 'stopped':   return t('podLogs.statusStopped');
    case 'error':     return t('podLogs.statusError');
    default:          return '';
  }
});

const canRestart = computed(
  () => store.state === 'ended' || store.state === 'stopped' || store.state === 'error',
);

function start() {
  if (!props.open || !props.clusterId || !container.value) return;
  if (mode.value === 'previous' && !previousAvailable.value) {
    void store.close();
    return;
  }
  void store.startStream(
    props.clusterId,
    props.namespace,
    props.podName,
    container.value,
    logStreamParams(mode.value),
  );
}

function selectMode(next: LogMode) {
  if (next === 'previous' && !previousAvailable.value) return;
  if (mode.value === next) return;
  mode.value = next;
  start();
}

function onContainerChange() {
  if (mode.value === 'previous' && !previousAvailable.value) mode.value = 'live';
  start();
}

function close() {
  emit('close');
}

watch(
  () => [props.open, props.clusterId, props.namespace, props.podName] as const,
  async ([open], prev) => {
    const wasOpen = prev?.[0] ?? false;
    if (!open) {
      await store.close();
      if (wasOpen && returnFocusTo) {
        returnFocusTo.focus();
        returnFocusTo = null;
      }
      return;
    }
    if (!wasOpen) {
      returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    mode.value = 'live';
    container.value = props.rawJson ? defaultLogContainer(props.rawJson, containers.value) : null;
    start();
    await nextTick();
    if (!wasOpen) closeButton.value?.focus();
  },
  { immediate: true },
);

// A container list that arrives after opening (pod still syncing) selects the default.
watch(containers, (list) => {
  if (!props.open || container.value || !props.rawJson) return;
  container.value = defaultLogContainer(props.rawJson, list);
  start();
});

// Leaving the screen with the dialog open must not leak the backend stream.
onBeforeUnmount(() => {
  if (props.open) void store.close();
});

/** Keeps Tab focus inside the dialog while it is open. */
function trapFocus(e: KeyboardEvent) {
  const root = panel.value;
  if (!root) return;
  const focusables = Array.from(
    root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), select, input, [href], [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="pl-backdrop"
      @mousedown.self="close"
    >
      <div
        ref="panel"
        class="pl-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pod-logs-title"
        @keydown.esc.stop="close"
        @keydown.tab="trapFocus"
      >
        <header class="pl-header">
          <div class="pl-title-block">
            <h2
              id="pod-logs-title"
              class="pl-title"
            >
              {{ t('podLogs.title', { pod: podName }) }}
            </h2>
            <span class="pl-namespace">{{ namespace }}</span>
          </div>
          <button
            ref="closeButton"
            class="pl-close"
            type="button"
            :aria-label="t('podLogs.close')"
            @click="close"
          >
            ×
          </button>
        </header>

        <div class="pl-controls">
          <label
            v-if="containers.length > 0"
            class="pl-field"
          >
            <span class="pl-field-label">{{ t('podLogs.container') }}</span>
            <select
              v-model="container"
              class="pl-select"
              @change="onContainerChange"
            >
              <option
                v-for="c in containers"
                :key="c.name"
                :value="c.name"
              >
                {{ c.name }}{{ c.init ? ` ${t('podLogs.init')}` : '' }}
                {{ c.restartCount > 0 ? ` · ${t('podLogs.restarts', { n: c.restartCount })}` : '' }}
              </option>
            </select>
          </label>

          <div
            class="pl-modes"
            role="group"
            :aria-label="t('podLogs.modeLabel')"
          >
            <button
              type="button"
              :class="['pl-mode', { active: mode === 'live' }]"
              :aria-pressed="mode === 'live'"
              @click="selectMode('live')"
            >
              {{ t('podLogs.live') }}
            </button>
            <button
              type="button"
              :class="['pl-mode', { active: mode === 'previous' }]"
              :aria-pressed="mode === 'previous'"
              :disabled="!previousAvailable"
              :title="previousAvailable ? t('podLogs.previousHint') : t('podLogs.noPrevious')"
              @click="selectMode('previous')"
            >
              {{ t('podLogs.previous') }}
            </button>
          </div>

          <span
            v-if="statusLabel"
            :class="['pl-status', `pl-status--${store.state}`]"
            role="status"
          >
            {{ statusLabel }}
          </span>

          <button
            v-if="canRestart && selected"
            type="button"
            class="pl-restart"
            @click="start"
          >
            {{ t('podLogs.reload') }}
          </button>
        </div>

        <p
          v-if="!clusterId"
          class="pl-note"
        >
          {{ t('podLogs.notConnected') }}
        </p>
        <p
          v-else-if="containers.length === 0"
          class="pl-note"
        >
          {{ t('podLogs.noContainers') }}
        </p>
        <p
          v-else-if="selected && !previousAvailable"
          class="pl-note pl-note--muted"
        >
          {{ t('podLogs.noPrevious') }}
        </p>

        <div class="pl-body">
          <LogViewer />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.pl-backdrop {
  position: fixed;
  inset: 0;
  z-index: 998;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-6);
  background: color-mix(in srgb, var(--color-text-primary) 40%, transparent);
}

.pl-panel {
  display: flex;
  flex-direction: column;
  width: 1100px;
  max-width: 100%;
  height: 760px;
  max-height: 100%;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-bg-surface);
  box-shadow: 0 16px 48px color-mix(in srgb, var(--color-text-primary) 20%, transparent);
  overflow: hidden;
}

.pl-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.pl-title-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.pl-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  font-family: var(--font-mono);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-namespace {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.pl-close {
  border: none;
  background: none;
  color: var(--color-text-secondary);
  font-size: var(--font-size-lg);
  line-height: 1;
  cursor: pointer;
}

.pl-close:hover {
  color: var(--color-text-primary);
}

.pl-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--color-border-subtle);
}

.pl-field {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.pl-field-label {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.pl-select {
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  padding: 2px var(--space-2);
}

.pl-modes {
  display: inline-flex;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  overflow: hidden;
}

.pl-mode {
  padding: 2px var(--space-3);
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.pl-mode + .pl-mode {
  border-left: 1px solid var(--color-border);
}

.pl-mode.active {
  background: var(--color-accent);
  color: #fff;
}

.pl-mode:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.pl-status {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
}

.pl-status--streaming {
  color: var(--color-success);
}

.pl-status--error {
  color: var(--color-error);
}

.pl-restart {
  padding: 2px var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-primary);
  font-size: var(--font-size-xs);
  cursor: pointer;
}

.pl-restart:hover {
  border-color: var(--color-accent);
}

.pl-note {
  padding: var(--space-2) var(--space-4) 0;
  font-size: var(--font-size-sm);
  color: var(--color-warning);
}

.pl-note--muted {
  color: var(--color-text-secondary);
}

.pl-body {
  flex: 1;
  min-height: 0;
  margin-top: var(--space-2);
}
</style>
