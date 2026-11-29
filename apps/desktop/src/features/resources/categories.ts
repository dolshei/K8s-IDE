import type { WorkloadKind } from './kinds/workloads/types';
import type { NetworkKind } from './kinds/network/types';
import type { StorageKind } from './kinds/storage/types';
import type { ConfigKind } from './kinds/config/types';
import type { AccessKind } from './kinds/access/types';

/** Sidebar resource categories. Each maps to a route (`/workloads`, …). */
export type ResourceCategory = 'workloads' | 'network' | 'storage' | 'config';

export const RESOURCE_CATEGORIES: readonly ResourceCategory[] = [
  'workloads',
  'network',
  'storage',
  'config',
];

const WORKLOAD_KINDS: readonly WorkloadKind[] = [
  'Pod',
  'Deployment',
  'StatefulSet',
  'DaemonSet',
  'ReplicaSet',
  'Job',
  'CronJob',
];

const NETWORK_KINDS: readonly NetworkKind[] = ['Service', 'Ingress', 'NetworkPolicy', 'Endpoints'];

const STORAGE_KINDS: readonly StorageKind[] = [
  'PersistentVolumeClaim',
  'PersistentVolume',
  'StorageClass',
];

// The "config" category also covers access-control kinds (see docs/user-guide.md).
const CONFIG_KINDS: readonly (ConfigKind | AccessKind)[] = [
  'ConfigMap',
  'Secret',
  'ResourceQuota',
  'LimitRange',
  'HorizontalPodAutoscaler',
  'PodDisruptionBudget',
  'ServiceAccount',
  'Role',
  'ClusterRole',
  'RoleBinding',
  'ClusterRoleBinding',
];

export const CATEGORY_KINDS: Readonly<Record<ResourceCategory, readonly string[]>> = {
  workloads: WORKLOAD_KINDS,
  network: NETWORK_KINDS,
  storage: STORAGE_KINDS,
  config: CONFIG_KINDS,
};

/**
 * Returns the kinds that belong to `category`, ordered as in CATEGORY_KINDS.
 * Without a category, returns `kinds` unchanged.
 */
export function kindsForCategory<T extends { kind: string }>(
  kinds: readonly T[],
  category: ResourceCategory | undefined,
): T[] {
  if (!category) return [...kinds];
  const order = CATEGORY_KINDS[category];
  return kinds
    .filter((k) => order.includes(k.kind))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
