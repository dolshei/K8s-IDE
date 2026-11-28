/**
 * Status-calculation helpers for Kubernetes workload resources.
 * Pure functions — no side effects, no Vue, no async.
 */

import type {
  PodStatus,
  PodStatusReason,
  ContainerStatus,
  ContainerState,
  ContainerSpec,
  ReplicaStatus,
  DaemonSetStatus,
  JobStatus,
  CronJobStatus,
} from './types';

// ── Internal helpers ──────────────────────────────────────────────────────────

function safeInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseContainerState(raw: Record<string, unknown> | null | undefined): ContainerState {
  if (!raw) return { type: 'Unknown' };

  if (raw['running']) {
    const r = raw['running'] as Record<string, unknown>;
    return { type: 'Running', startedAt: (r['startedAt'] as string | null) ?? null };
  }

  if (raw['waiting']) {
    const w = raw['waiting'] as Record<string, unknown>;
    return {
      type: 'Waiting',
      reason: (w['reason'] as string | null) ?? null,
      message: (w['message'] as string | null) ?? null,
    };
  }

  if (raw['terminated']) {
    const t = raw['terminated'] as Record<string, unknown>;
    return {
      type: 'Terminated',
      reason: (t['reason'] as string | null) ?? null,
      exitCode: safeInt(t['exitCode']),
    };
  }

  return { type: 'Unknown' };
}

function parseContainerStatuses(raw: unknown): ContainerStatus[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((cs: Record<string, unknown>) => ({
    name: (cs['name'] as string) ?? '',
    image: (cs['image'] as string) ?? '',
    ready: Boolean(cs['ready']),
    restartCount: safeInt(cs['restartCount']),
    state: parseContainerState(cs['state'] as Record<string, unknown> | null),
  }));
}

/**
 * Derive the display reason for a container that is Waiting.
 * CrashLoopBackOff and image errors take priority.
 */
function waitingReason(cs: ContainerStatus[]): PodStatusReason | null {
  for (const c of cs) {
    if (c.state.type !== 'Waiting') continue;
    const r = c.state.reason;
    if (r === 'CrashLoopBackOff') return 'CrashLoopBackOff';
    if (r === 'ImagePullBackOff') return 'ImagePullBackOff';
    if (r === 'ErrImagePull') return 'ErrImagePull';
    if (r === 'CreateContainerConfigError') return 'CreateContainerConfigError';
    if (r === 'ContainerCreating') return 'ContainerCreating';
    if (r === 'PodInitializing') return 'PodInitializing';
  }
  return null;
}

/**
 * Check if any container terminated with OOMKilled.
 */
function hasOomKill(cs: ContainerStatus[]): boolean {
  return cs.some(
    (c) => c.state.type === 'Terminated' && c.state.reason === 'OOMKilled',
  );
}

// ── Pod ──────────────────────────────────────────────────────────────────────

/**
 * Compute display-ready pod status from raw `rawJson`.
 *
 * Priority order (matches kubectl logic):
 *   Terminating > init-container states > container waiting states >
 *   OOMKilled > phase/reason
 */
export function podStatus(rawJson: string): PodStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return {
      reason: 'Unknown',
      readyContainers: 0,
      totalContainers: 0,
      restarts: 0,
      containers: [],
      initContainers: [],
    };
  }

  const meta = (obj['metadata'] ?? {}) as Record<string, unknown>;
  const status = (obj['status'] ?? {}) as Record<string, unknown>;

  const containers = parseContainerStatuses(status['containerStatuses']);
  const initContainers = parseContainerStatuses(status['initContainerStatuses']);

  const totalContainers = containers.length;
  const readyContainers = containers.filter((c) => c.ready).length;
  const restarts = containers.reduce((s, c) => s + c.restartCount, 0);

  // 1. Terminating: pod has deletionTimestamp
  if (meta['deletionTimestamp']) {
    return { reason: 'Terminating', readyContainers, totalContainers, restarts, containers, initContainers };
  }

  // 2. Init containers: check for waiting/error states
  const initWaiting = waitingReason(initContainers);
  if (initWaiting) {
    return { reason: initWaiting, readyContainers, totalContainers, restarts, containers, initContainers };
  }

  // 3. Regular containers: check for critical waiting reasons
  const containerWaiting = waitingReason(containers);
  if (containerWaiting) {
    return { reason: containerWaiting, readyContainers, totalContainers, restarts, containers, initContainers };
  }

  // 4. OOMKilled (terminated)
  if (hasOomKill(containers)) {
    return { reason: 'OOMKilled', readyContainers, totalContainers, restarts, containers, initContainers };
  }

  // 5. status.reason field (e.g. "Evicted")
  const statusReason = status['reason'] as string | undefined;

  // 6. phase → mapped reason
  const phase = (status['phase'] as string | undefined) ?? 'Unknown';

  let reason: PodStatusReason;
  if (statusReason) {
    reason = (statusReason as PodStatusReason) ?? 'Unknown';
  } else if (phase === 'Running') {
    // All containers must be ready, otherwise still "Running" but partially ready
    reason = 'Running';
  } else if (phase === 'Succeeded') {
    reason = 'Succeeded';
  } else if (phase === 'Failed') {
    // Check terminated containers for Error
    const anyError = containers.some(
      (c) => c.state.type === 'Terminated' && c.state.exitCode !== 0 && c.state.reason !== 'OOMKilled',
    );
    reason = anyError ? 'Error' : 'Failed';
  } else if (phase === 'Pending') {
    reason = 'Pending';
  } else {
    reason = 'Unknown';
  }

  return { reason, readyContainers, totalContainers, restarts, containers, initContainers };
}

// ── Deployment ────────────────────────────────────────────────────────────────

export function deploymentStatus(rawJson: string): ReplicaStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { desired: 0, ready: 0, available: 0, upToDate: 0 };
  }

  const spec = (obj['spec'] ?? {}) as Record<string, unknown>;
  const status = (obj['status'] ?? {}) as Record<string, unknown>;

  return {
    desired: safeInt(spec['replicas'], 0),
    ready: safeInt(status['readyReplicas']),
    available: safeInt(status['availableReplicas']),
    upToDate: safeInt(status['updatedReplicas']),
  };
}

// ── StatefulSet ───────────────────────────────────────────────────────────────

export function statefulSetStatus(rawJson: string): ReplicaStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { desired: 0, ready: 0, available: 0, upToDate: 0 };
  }

  const spec = (obj['spec'] ?? {}) as Record<string, unknown>;
  const status = (obj['status'] ?? {}) as Record<string, unknown>;

  return {
    desired: safeInt(spec['replicas'], 1),
    ready: safeInt(status['readyReplicas']),
    available: safeInt(status['availableReplicas']),
    upToDate: safeInt(status['updatedReplicas']),
  };
}

// ── DaemonSet ─────────────────────────────────────────────────────────────────

export function daemonSetStatus(rawJson: string): DaemonSetStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { desired: 0, current: 0, ready: 0, upToDate: 0, available: 0 };
  }

  const status = (obj['status'] ?? {}) as Record<string, unknown>;

  return {
    desired: safeInt(status['desiredNumberScheduled']),
    current: safeInt(status['currentNumberScheduled']),
    ready: safeInt(status['numberReady']),
    upToDate: safeInt(status['updatedNumberScheduled']),
    available: safeInt(status['numberAvailable']),
  };
}

// ── ReplicaSet ────────────────────────────────────────────────────────────────

export function replicaSetStatus(rawJson: string): ReplicaStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { desired: 0, ready: 0, available: 0, upToDate: 0 };
  }

  const spec = (obj['spec'] ?? {}) as Record<string, unknown>;
  const status = (obj['status'] ?? {}) as Record<string, unknown>;

  return {
    desired: safeInt(spec['replicas'], 0),
    ready: safeInt(status['readyReplicas']),
    available: safeInt(status['availableReplicas']),
    upToDate: safeInt(status['fullyLabeledReplicas']),
  };
}

// ── Job ───────────────────────────────────────────────────────────────────────

export function jobStatus(rawJson: string): JobStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { active: 0, succeeded: 0, failed: 0, completions: null, complete: false };
  }

  const spec = (obj['spec'] ?? {}) as Record<string, unknown>;
  const status = (obj['status'] ?? {}) as Record<string, unknown>;
  const conditions = Array.isArray(status['conditions']) ? (status['conditions'] as Array<Record<string, unknown>>) : [];

  const complete = conditions.some((c) => c['type'] === 'Complete' && c['status'] === 'True');

  return {
    active: safeInt(status['active']),
    succeeded: safeInt(status['succeeded']),
    failed: safeInt(status['failed']),
    completions: spec['completions'] != null ? safeInt(spec['completions']) : null,
    complete,
  };
}

// ── CronJob ───────────────────────────────────────────────────────────────────

export function cronJobStatus(rawJson: string): CronJobStatus {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return { active: 0, lastScheduleTime: null, suspended: false, schedule: '' };
  }

  const spec = (obj['spec'] ?? {}) as Record<string, unknown>;
  const status = (obj['status'] ?? {}) as Record<string, unknown>;
  const active = Array.isArray(status['active']) ? (status['active'] as unknown[]).length : 0;

  return {
    active,
    lastScheduleTime: (status['lastScheduleTime'] as string | null) ?? null,
    suspended: Boolean(spec['suspend']),
    schedule: (spec['schedule'] as string) ?? '',
  };
}

// ── Container spec (for detail sections) ────────────────────────────────────

export function containerSpecs(rawJson: string): ContainerSpec[] {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    return [];
  }

  const spec = (obj['spec'] ?? {}) as Record<string, unknown>;
  const rawContainers = Array.isArray(spec['containers']) ? (spec['containers'] as Array<Record<string, unknown>>) : [];

  return rawContainers.map((c) => {
    const ports = Array.isArray(c['ports'])
      ? (c['ports'] as Array<Record<string, unknown>>).map((p) => ({
          containerPort: safeInt(p['containerPort']),
          protocol: (p['protocol'] as string) ?? 'TCP',
          name: (p['name'] as string | null) ?? null,
        }))
      : [];

    const res = (c['resources'] ?? {}) as Record<string, unknown>;
    const req = (res['requests'] ?? {}) as Record<string, unknown>;
    const lim = (res['limits'] ?? {}) as Record<string, unknown>;

    return {
      name: (c['name'] as string) ?? '',
      image: (c['image'] as string) ?? '',
      ports,
      resources: {
        requestsCpu: (req['cpu'] as string | null) ?? null,
        requestsMemory: (req['memory'] as string | null) ?? null,
        limitsCpu: (lim['cpu'] as string | null) ?? null,
        limitsMemory: (lim['memory'] as string | null) ?? null,
      },
    };
  });
}
