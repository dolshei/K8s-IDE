import { commands, events } from '@kide/bindings';

export type {
  ResourceRef,
  ResourceKindInfo,
  PrinterColumn,
  ResourceObject,
  LabelEntry,
  ResourceEvent,
  CanIResult,
  SubscriptionId,
} from '@kide/bindings';

import type {
  ResourceRef as ResourceRefType,
  ResourceKindInfo as ResourceKindInfoType,
  ResourceObject as ResourceObjectType,
  CanIResult as CanIResultType,
  SubscriptionId as SubscriptionIdType,
} from '@kide/bindings';

export function listKinds(clusterId: string): Promise<ResourceKindInfoType[]> {
  return commands.listKinds(clusterId);
}

export function getResource(
  resourceRef: ResourceRefType,
): Promise<ResourceObjectType | null> {
  return commands.getResource(resourceRef);
}

export function subscribeResourceList(
  resourceRef: ResourceRefType,
): Promise<SubscriptionIdType> {
  return commands.subscribeResourceList(resourceRef);
}

export async function unsubscribeResourceList(
  subscriptionId: SubscriptionIdType,
): Promise<void> {
  await commands.unsubscribeResourceList(subscriptionId);
}

export function canI(verb: string, resourceRef: ResourceRefType): Promise<CanIResultType> {
  return commands.canI(verb, resourceRef);
}

export const resourceEvents = {
  resourceEvent: events.resourceEvent,
};
