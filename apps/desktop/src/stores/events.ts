import { defineStore } from 'pinia';
import { ref } from 'vue';
import { eventsApi } from '../api';
import type { K8sEventEntry, EventsWatchId } from '../api/events';

export type EventsStreamState = 'idle' | 'streaming' | 'stopped' | 'error';

let _eventCounter = 0;

export interface StoredEvent {
  id: number;
  entry: K8sEventEntry;
}

export const useEventsStore = defineStore('events', () => {
  const events = ref<StoredEvent[]>([]);
  const watchId = ref<EventsWatchId | null>(null);
  const streamState = ref<EventsStreamState>('idle');
  const errorMessage = ref<string | null>(null);
  const follow = ref(true);

  async function startWatch(clusterId: string, namespace: string | null) {
    if (streamState.value === 'streaming') await stopWatch();
    events.value = [];
    errorMessage.value = null;
    streamState.value = 'streaming';

    try {
      watchId.value = await eventsApi.watchK8sEvents(clusterId, namespace, (batch) => {
        for (const entry of batch.events) {
          events.value.push({ id: ++_eventCounter, entry });
        }
      });
    } catch (err) {
      errorMessage.value = err instanceof Error ? err.message : String(err);
      streamState.value = 'error';
    }
  }

  async function stopWatch() {
    if (!watchId.value) return;
    try {
      await eventsApi.stopEventsWatch(watchId.value);
    } catch {
      // best-effort
    }
    watchId.value = null;
    streamState.value = 'stopped';
  }

  function clear() {
    events.value = [];
    watchId.value = null;
    streamState.value = 'idle';
    errorMessage.value = null;
    follow.value = true;
  }

  return {
    events,
    watchId,
    streamState,
    errorMessage,
    follow,
    startWatch,
    stopWatch,
    clear,
  };
});
