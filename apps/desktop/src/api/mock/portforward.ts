import type {
  PortForwardId,
  PortForwardParams,
  PortForwardInfo,
} from '@kide/bindings';

let _counter = 0;
function newId(): PortForwardId {
  return `mock-pf-${++_counter}`;
}

const _sessions = new Map<string, PortForwardInfo>();

export function startPortForward(params: PortForwardParams): Promise<PortForwardId> {
  const id = newId();
  _sessions.set(id, { id, params, status: { type: 'active' } });
  return Promise.resolve(id);
}

export function stopPortForward(id: PortForwardId): Promise<void> {
  _sessions.delete(id);
  return Promise.resolve();
}

export function listPortForwards(clusterId: string): Promise<PortForwardInfo[]> {
  return Promise.resolve(
    [..._sessions.values()].filter((info) => info.params.clusterId === clusterId),
  );
}
