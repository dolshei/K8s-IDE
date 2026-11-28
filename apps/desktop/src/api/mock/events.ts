import type { EventsWatchId, EventsBatch } from '@kide/bindings';

let _counter = 0;
function newId(): EventsWatchId {
  return `mock-ew-${++_counter}`;
}

const _timers = new Map<string, ReturnType<typeof setInterval>>();

export function watchK8sEvents(
  _clusterId: string,
  namespace: string | null,
  onBatch: (batch: EventsBatch) => void,
): Promise<EventsWatchId> {
  const id = newId();
  let seq = 0;
  const timer = setInterval(() => {
    seq++;
    onBatch({
      events: [
        {
          namespace: namespace ?? 'default',
          name: `mock-event-${seq}`,
          reason: 'Scheduled',
          message: `목 이벤트 #${seq} — fake K8s event`,
          kind: 'Pod',
          involvedObject: `mock-pod-${seq}`,
          eventType: 'Normal',
          count: seq,
          firstTime: new Date().toISOString(),
          lastTime: new Date().toISOString(),
        },
      ],
    });
  }, 2000);
  _timers.set(id, timer);
  return Promise.resolve(id);
}

export function stopEventsWatch(id: EventsWatchId): Promise<void> {
  const timer = _timers.get(id);
  if (timer) {
    clearInterval(timer);
    _timers.delete(id);
  }
  return Promise.resolve();
}
