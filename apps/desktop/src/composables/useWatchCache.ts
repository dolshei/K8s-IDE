import { computed, onUnmounted, ref, shallowRef, triggerRef } from 'vue';
import type { ResourceEvent, ResourceObject, ResourceRef, SubscriptionId } from '../api/resource';
import {
  resourceEvents,
  subscribeResourceList,
  unsubscribeResourceList,
} from '../api/resource';

// ── Types ─────────────────────────────────────────────────────────────────────

export type CacheState = 'idle' | 'syncing' | 'live' | 'error';

// ── Composable ────────────────────────────────────────────────────────────────

/**
 * Reactive watch cache for a single resource kind subscription.
 *
 * Usage:
 *   const { rows, state, start, stop } = useWatchCache();
 *   await start(resourceRef);     // subscribe and begin receiving events
 *   await stop();                 // unsubscribe and clear cache
 */
export function useWatchCache() {
  // shallowRef so Vue only tracks the Map reference, not every entry.
  const cache = shallowRef(new Map<string, ResourceObject>());
  const state = ref<CacheState>('idle');
  const error = ref<string | null>(null);

  let currentSubId: SubscriptionId | null = null;
  let unlisten: (() => void) | null = null;
  // Buffer for objects received during the initial SYNCED list.
  let syncBuffer = new Map<string, ResourceObject>();

  const rows = computed<ResourceObject[]>(() => Array.from(cache.value.values()));

  async function start(resourceRef: ResourceRef): Promise<void> {
    await stop();
    state.value = 'syncing';
    syncBuffer = new Map();

    const subId = await subscribeResourceList(resourceRef);
    currentSubId = subId;

    const unl = await resourceEvents.resourceEvent.listen((event: { payload: ResourceEvent }) => {
      const ev = event.payload;
      if (ev.subscriptionId !== currentSubId) return;

      if (state.value === 'syncing') {
        switch (ev.type) {
          case 'ADDED':
            syncBuffer.set(ev.object.uid, ev.object);
            break;
          case 'SYNCED':
            cache.value = new Map(syncBuffer);
            syncBuffer = new Map();
            state.value = 'live';
            break;
        }
      } else {
        switch (ev.type) {
          case 'ADDED':
          case 'MODIFIED':
            cache.value.set(ev.object.uid, ev.object);
            triggerRef(cache);
            break;
          case 'DELETED':
            cache.value.delete(ev.uid);
            triggerRef(cache);
            break;
        }
      }
    });

    unlisten = unl as () => void;
  }

  async function stop(): Promise<void> {
    unlisten?.();
    unlisten = null;

    if (currentSubId) {
      await unsubscribeResourceList(currentSubId).catch(() => {});
      currentSubId = null;
    }

    cache.value = new Map();
    syncBuffer = new Map();
    state.value = 'idle';
    error.value = null;
  }

  onUnmounted(() => {
    void stop();
  });

  return { rows, state, error, start, stop };
}
