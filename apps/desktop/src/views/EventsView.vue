<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useActiveClusterId } from '../composables/useActiveClusterId';
import { useEventsStore } from '../stores/events';
import { useNavigationStore, NamespaceFilter } from '../features/navigation';
import { EventsTable } from '../features/events';

const { t } = useI18n();
const eventsStore = useEventsStore();
const navStore = useNavigationStore();

const clusterId = useActiveClusterId();

function selectedNamespace(): string | null {
  const ns = navStore.selectedNamespacesByCluster[clusterId.value] ?? [];
  return ns.length === 1 ? ns[0] : null;
}

async function handleStart() {
  await eventsStore.startWatch(clusterId.value, selectedNamespace());
}

async function handleStop() {
  await eventsStore.stopWatch();
}

function handleClear() {
  eventsStore.clear();
}

onMounted(() => {
  eventsStore.startWatch(clusterId.value, null);
});

onUnmounted(() => {
  eventsStore.stopWatch();
  eventsStore.clear();
});
</script>

<template>
  <div class="events-view">
    <!-- Toolbar -->
    <div class="events-toolbar">
      <h1 class="events-title">{{ t('events.title') }}</h1>
      <NamespaceFilter
        :cluster-id="clusterId"
        :available-namespaces="[]"
      />
      <button
        v-if="eventsStore.streamState !== 'streaming'"
        class="ctrl-btn"
        :aria-label="t('events.start')"
        @click="handleStart"
      >
        {{ t('events.start') }}
      </button>
      <button
        v-else
        class="ctrl-btn"
        :aria-label="t('events.stop')"
        @click="handleStop"
      >
        {{ t('events.stop') }}
      </button>
      <button
        class="ctrl-btn"
        :aria-label="t('events.clear')"
        @click="handleClear"
      >
        {{ t('events.clear') }}
      </button>
      <label class="follow-label">
        <input
          v-model="eventsStore.follow"
          type="checkbox"
        />
        {{ t('events.follow') }}
      </label>
      <span
        v-if="eventsStore.streamState === 'streaming'"
        class="stream-indicator"
        :aria-label="t('events.streaming')"
      >
        {{ t('events.streaming') }}
      </span>
    </div>

    <!-- Error banner -->
    <div
      v-if="eventsStore.streamState === 'error'"
      class="events-error"
      role="alert"
    >
      {{ eventsStore.errorMessage }}
    </div>

    <!-- Events table -->
    <div class="events-content">
      <EventsTable
        :events="eventsStore.events"
        :follow="eventsStore.follow"
      />
    </div>
  </div>
</template>

<style scoped>
.events-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.events-toolbar {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.events-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

.ctrl-btn {
  font-size: var(--font-size-sm);
  font-family: var(--font-family);
  color: var(--color-text-secondary);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  padding: var(--space-1) var(--space-3);
  height: 28px;
  cursor: pointer;
  transition: background 80ms ease;
}

.ctrl-btn:hover {
  background: var(--color-bg-hover);
  color: var(--color-text-primary);
}

.follow-label {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  cursor: pointer;
  user-select: none;
}

.stream-indicator {
  font-size: var(--font-size-xs);
  color: var(--color-success, #22c55e);
  margin-left: auto;
}

.events-error {
  padding: var(--space-2) var(--space-4);
  background: var(--color-error-subtle, rgba(239,68,68,0.12));
  color: var(--color-error, #ef4444);
  font-size: var(--font-size-sm);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.events-content {
  flex: 1;
  overflow: hidden;
}
</style>
