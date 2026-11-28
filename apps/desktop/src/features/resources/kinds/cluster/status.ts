import type { NamespaceInfo, NodeInfo, NodeCondition } from './types';

export function namespaceStatus(rawJson: string): NamespaceInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      status?: { phase?: string };
    };
    return { phase: obj.status?.phase ?? 'Active' };
  } catch {
    return { phase: 'Unknown' };
  }
}

export function nodeStatus(rawJson: string): NodeInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      metadata?: { labels?: Record<string, string> };
      spec?: { unschedulable?: boolean };
      status?: {
        conditions?: Array<{
          type?: string;
          status?: string;
          reason?: string;
        }>;
        nodeInfo?: {
          kubeletVersion?: string;
          osImage?: string;
        };
        allocatable?: {
          cpu?: string;
          memory?: string;
        };
      };
    };

    const labels = obj.metadata?.labels ?? {};
    const roles = Object.keys(labels)
      .filter((k) => k.startsWith('node-role.kubernetes.io/'))
      .map((k) => k.replace('node-role.kubernetes.io/', ''));

    const rawConditions = obj.status?.conditions ?? [];
    const conditions: NodeCondition[] = rawConditions.map((c) => ({
      type: c.type ?? 'Unknown',
      status: c.status ?? 'Unknown',
      reason: c.reason ?? null,
    }));

    const readyCondition = conditions.find((c) => c.type === 'Ready');
    const ready = readyCondition?.status === 'True';

    return {
      ready,
      roles: roles.length > 0 ? roles : ['worker'],
      kubeletVersion: obj.status?.nodeInfo?.kubeletVersion ?? '-',
      osImage: obj.status?.nodeInfo?.osImage ?? '-',
      unschedulable: obj.spec?.unschedulable ?? false,
      conditions,
      allocatableCpu: obj.status?.allocatable?.cpu ?? null,
      allocatableMemory: obj.status?.allocatable?.memory ?? null,
    };
  } catch {
    return {
      ready: false,
      roles: [],
      kubeletVersion: '-',
      osImage: '-',
      unschedulable: false,
      conditions: [],
      allocatableCpu: null,
      allocatableMemory: null,
    };
  }
}
