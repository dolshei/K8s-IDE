export type ClusterKind = 'Namespace' | 'Node';

export interface NamespaceInfo {
  phase: string;
}

export interface NodeCondition {
  type: string;
  status: string;
  reason: string | null;
}

export interface NodeInfo {
  ready: boolean;
  roles: string[];
  kubeletVersion: string;
  osImage: string;
  unschedulable: boolean;
  conditions: NodeCondition[];
  allocatableCpu: string | null;
  allocatableMemory: string | null;
}
