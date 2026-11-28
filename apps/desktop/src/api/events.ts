import { Channel } from '@tauri-apps/api/core';
import { commands } from '@kide/bindings';

export type {
  EventsWatchId,
  K8sEventEntry,
  EventsBatch,
  EventsWatchError,
} from '@kide/bindings';

import type {
  EventsWatchId as EventsWatchIdType,
  EventsBatch as EventsBatchType,
} from '@kide/bindings';

/** Start watching Kubernetes events. Returns a watch id. Delivers batches via callback. */
export function watchK8sEvents(
  clusterId: string,
  namespace: string | null,
  onBatch: (batch: EventsBatchType) => void,
): Promise<EventsWatchIdType> {
  const ch = new Channel<EventsBatchType>();
  ch.onmessage = onBatch;
  return commands.watchK8sEvents(clusterId, namespace, ch);
}

/** Stop an active events-watch session. */
export function stopEventsWatch(id: EventsWatchIdType): Promise<void> {
  return commands.stopEventsWatch(id).then(() => {});
}
