/**
 * Workload-domain types shared by status calculators and UI components.
 * All types are plain data — no Vue reactivity.
 */

export type WorkloadKind =
  | 'Pod'
  | 'Deployment'
  | 'StatefulSet'
  | 'DaemonSet'
  | 'ReplicaSet'
  | 'Job'
  | 'CronJob';

// ── Pod ──────────────────────────────────────────────────────────────────────

export type PodStatusReason =
  | 'Running'
  | 'Pending'
  | 'Succeeded'
  | 'Failed'
  | 'Terminating'
  | 'CrashLoopBackOff'
  | 'ImagePullBackOff'
  | 'ErrImagePull'
  | 'OOMKilled'
  | 'Error'
  | 'Completed'
  | 'CreateContainerConfigError'
  | 'ContainerCreating'
  | 'PodInitializing'
  | 'Unknown';

export interface ContainerStatus {
  name: string;
  image: string;
  ready: boolean;
  restartCount: number;
  state: ContainerState;
}

export type ContainerState =
  | { type: 'Running'; startedAt: string | null }
  | { type: 'Waiting'; reason: string | null; message: string | null }
  | { type: 'Terminated'; reason: string | null; exitCode: number }
  | { type: 'Unknown' };

export interface PodStatus {
  reason: PodStatusReason;
  readyContainers: number;
  totalContainers: number;
  restarts: number;
  containers: ContainerStatus[];
  initContainers: ContainerStatus[];
}

// ── Workload replica statuses ─────────────────────────────────────────────────

export interface ReplicaStatus {
  desired: number;
  ready: number;
  available: number;
  upToDate: number;
}

export interface DaemonSetStatus {
  desired: number;
  current: number;
  ready: number;
  upToDate: number;
  available: number;
}

export interface JobStatus {
  active: number;
  succeeded: number;
  failed: number;
  completions: number | null;
  complete: boolean;
}

export interface CronJobStatus {
  active: number;
  lastScheduleTime: string | null;
  suspended: boolean;
  schedule: string;
}

// ── Generic container spec (for detail panel) ─────────────────────────────────

export interface ContainerSpec {
  name: string;
  image: string;
  ports: Array<{ containerPort: number; protocol: string; name: string | null }>;
  resources: {
    requestsCpu: string | null;
    requestsMemory: string | null;
    limitsCpu: string | null;
    limitsMemory: string | null;
  };
}
