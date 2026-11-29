import { commands, events } from '@kide/bindings';

export const portForwardEvents = {
  statusChanged: events.portForwardStatusChanged,
};

export type {
  PortForwardId,
  PortForwardParams,
  PortForwardInfo,
  PortForwardStatus,
  ForwardTarget,
  PortForwardError,
} from '@kide/bindings';

import type {
  PortForwardId as PortForwardIdType,
  PortForwardParams as PortForwardParamsType,
  PortForwardInfo as PortForwardInfoType,
} from '@kide/bindings';

/** Start a new port-forward session. Returns the session id. */
export function startPortForward(
  params: PortForwardParamsType,
): Promise<PortForwardIdType> {
  return commands.startPortForward(params);
}

/** Stop an active port-forward session. */
export function stopPortForward(id: PortForwardIdType): Promise<void> {
  return commands.stopPortForward(id).then(() => {});
}

/** List all active port-forward sessions for a cluster. */
export function listPortForwards(clusterId: string): Promise<PortForwardInfoType[]> {
  return commands.listPortForwards(clusterId);
}
