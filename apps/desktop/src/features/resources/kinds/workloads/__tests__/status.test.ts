import { describe, it, expect } from 'vitest';
import {
  podStatus,
  deploymentStatus,
  statefulSetStatus,
  daemonSetStatus,
  replicaSetStatus,
  jobStatus,
  cronJobStatus,
  containerSpecs,
} from '../status';

// ── Helpers ──────────────────────────────────────────────────────────────────

function pod(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    apiVersion: 'v1',
    kind: 'Pod',
    metadata: { name: 'test-pod', namespace: 'default', creationTimestamp: '2024-01-01T00:00:00Z' },
    spec: {
      containers: [{ name: 'app', image: 'nginx:latest' }],
    },
    status: {
      phase: 'Running',
      containerStatuses: [
        { name: 'app', image: 'nginx:latest', ready: true, restartCount: 0, state: { running: { startedAt: '2024-01-01T00:00:01Z' } } },
      ],
    },
    ...overrides,
  });
}

function withPhase(phase: string): string {
  return pod({ status: { phase, containerStatuses: [] } });
}

function withWaitingReason(reason: string): string {
  return pod({
    status: {
      phase: 'Pending',
      containerStatuses: [
        { name: 'app', image: 'nginx:latest', ready: false, restartCount: 3, state: { waiting: { reason, message: 'back-off' } } },
      ],
    },
  });
}

function withTerminatedReason(reason: string, exitCode: number): string {
  return pod({
    status: {
      phase: 'Failed',
      containerStatuses: [
        { name: 'app', image: 'nginx:latest', ready: false, restartCount: 1, state: { terminated: { reason, exitCode } } },
      ],
    },
  });
}

// ── Pod status ───────────────────────────────────────────────────────────────

describe('podStatus', () => {
  it('Running — 모든 컨테이너 ready', () => {
    const s = podStatus(pod());
    expect(s.reason).toBe('Running');
    expect(s.readyContainers).toBe(1);
    expect(s.totalContainers).toBe(1);
    expect(s.restarts).toBe(0);
  });

  it('Pending — phase Pending, 컨테이너 상태 없음', () => {
    expect(podStatus(withPhase('Pending')).reason).toBe('Pending');
  });

  it('Succeeded — phase Succeeded', () => {
    expect(podStatus(withPhase('Succeeded')).reason).toBe('Succeeded');
  });

  it('Failed — phase Failed, 비정상 종료', () => {
    const s = podStatus(withTerminatedReason('Error', 1));
    expect(s.reason).toBe('Error');
  });

  it('Terminating — deletionTimestamp 존재', () => {
    const raw = pod({
      metadata: { name: 'test-pod', namespace: 'default', deletionTimestamp: '2024-06-01T00:00:00Z', creationTimestamp: '2024-01-01T00:00:00Z' },
    });
    expect(podStatus(raw).reason).toBe('Terminating');
  });

  it('CrashLoopBackOff — 컨테이너 waiting reason', () => {
    expect(podStatus(withWaitingReason('CrashLoopBackOff')).reason).toBe('CrashLoopBackOff');
  });

  it('ImagePullBackOff — 컨테이너 waiting reason', () => {
    expect(podStatus(withWaitingReason('ImagePullBackOff')).reason).toBe('ImagePullBackOff');
  });

  it('ErrImagePull — 컨테이너 waiting reason', () => {
    expect(podStatus(withWaitingReason('ErrImagePull')).reason).toBe('ErrImagePull');
  });

  it('OOMKilled — 컨테이너 terminated reason OOMKilled', () => {
    expect(podStatus(withTerminatedReason('OOMKilled', 137)).reason).toBe('OOMKilled');
  });

  it('ContainerCreating — 컨테이너 waiting reason', () => {
    expect(podStatus(withWaitingReason('ContainerCreating')).reason).toBe('ContainerCreating');
  });

  it('PodInitializing — init 컨테이너 waiting reason', () => {
    const raw = pod({
      status: {
        phase: 'Pending',
        initContainerStatuses: [
          { name: 'init', image: 'busybox:latest', ready: false, restartCount: 0, state: { waiting: { reason: 'PodInitializing' } } },
        ],
        containerStatuses: [],
      },
    });
    expect(podStatus(raw).reason).toBe('PodInitializing');
  });

  it('CreateContainerConfigError — 컨테이너 waiting reason', () => {
    expect(podStatus(withWaitingReason('CreateContainerConfigError')).reason).toBe('CreateContainerConfigError');
  });

  it('Unknown — phase Unknown', () => {
    expect(podStatus(withPhase('Unknown')).reason).toBe('Unknown');
  });

  it('restarts — 재시작 횟수 합산', () => {
    const raw = pod({
      status: {
        phase: 'Running',
        containerStatuses: [
          { name: 'app', image: 'nginx:latest', ready: true, restartCount: 5, state: { running: { startedAt: null } } },
          { name: 'sidecar', image: 'envoy:latest', ready: true, restartCount: 2, state: { running: { startedAt: null } } },
        ],
      },
    });
    expect(podStatus(raw).restarts).toBe(7);
  });

  it('invalid JSON — Unknown 반환', () => {
    expect(podStatus('not-json').reason).toBe('Unknown');
  });

  it('Terminating이 CrashLoopBackOff보다 우선', () => {
    const raw = pod({
      metadata: { name: 'test-pod', namespace: 'default', deletionTimestamp: '2024-06-01T00:00:00Z', creationTimestamp: '2024-01-01T00:00:00Z' },
      status: {
        phase: 'Running',
        containerStatuses: [
          { name: 'app', image: 'nginx:latest', ready: false, restartCount: 10, state: { waiting: { reason: 'CrashLoopBackOff' } } },
        ],
      },
    });
    expect(podStatus(raw).reason).toBe('Terminating');
  });
});

// ── Deployment ────────────────────────────────────────────────────────────────

describe('deploymentStatus', () => {
  it('정상 복제본 수 반환', () => {
    const raw = JSON.stringify({
      spec: { replicas: 3 },
      status: { readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3 },
    });
    const s = deploymentStatus(raw);
    expect(s).toEqual({ desired: 3, ready: 3, available: 3, upToDate: 3 });
  });

  it('rollingUpdate 중 — ready < desired', () => {
    const raw = JSON.stringify({
      spec: { replicas: 5 },
      status: { readyReplicas: 3, availableReplicas: 3, updatedReplicas: 2 },
    });
    const s = deploymentStatus(raw);
    expect(s.desired).toBe(5);
    expect(s.ready).toBe(3);
    expect(s.upToDate).toBe(2);
  });

  it('invalid JSON — 0 반환', () => {
    const s = deploymentStatus('bad');
    expect(s.desired).toBe(0);
  });
});

// ── StatefulSet ───────────────────────────────────────────────────────────────

describe('statefulSetStatus', () => {
  it('정상 복제본 수', () => {
    const raw = JSON.stringify({
      spec: { replicas: 3 },
      status: { readyReplicas: 3, availableReplicas: 3, updatedReplicas: 3 },
    });
    expect(statefulSetStatus(raw)).toEqual({ desired: 3, ready: 3, available: 3, upToDate: 3 });
  });
});

// ── DaemonSet ─────────────────────────────────────────────────────────────────

describe('daemonSetStatus', () => {
  it('모든 노드 준비 완료', () => {
    const raw = JSON.stringify({
      status: {
        desiredNumberScheduled: 4,
        currentNumberScheduled: 4,
        numberReady: 4,
        updatedNumberScheduled: 4,
        numberAvailable: 4,
      },
    });
    const s = daemonSetStatus(raw);
    expect(s).toEqual({ desired: 4, current: 4, ready: 4, upToDate: 4, available: 4 });
  });

  it('rolling update 중', () => {
    const raw = JSON.stringify({
      status: {
        desiredNumberScheduled: 4,
        currentNumberScheduled: 4,
        numberReady: 2,
        updatedNumberScheduled: 2,
        numberAvailable: 2,
      },
    });
    const s = daemonSetStatus(raw);
    expect(s.ready).toBe(2);
    expect(s.upToDate).toBe(2);
  });
});

// ── ReplicaSet ────────────────────────────────────────────────────────────────

describe('replicaSetStatus', () => {
  it('복제본 수 반환', () => {
    const raw = JSON.stringify({
      spec: { replicas: 2 },
      status: { readyReplicas: 2, availableReplicas: 2, fullyLabeledReplicas: 2 },
    });
    expect(replicaSetStatus(raw)).toEqual({ desired: 2, ready: 2, available: 2, upToDate: 2 });
  });
});

// ── Job ───────────────────────────────────────────────────────────────────────

describe('jobStatus', () => {
  it('완료된 Job', () => {
    const raw = JSON.stringify({
      spec: { completions: 3 },
      status: {
        active: 0,
        succeeded: 3,
        failed: 0,
        conditions: [{ type: 'Complete', status: 'True' }],
      },
    });
    const s = jobStatus(raw);
    expect(s.complete).toBe(true);
    expect(s.succeeded).toBe(3);
    expect(s.completions).toBe(3);
  });

  it('실패한 Job', () => {
    const raw = JSON.stringify({
      spec: {},
      status: { active: 0, succeeded: 0, failed: 2 },
    });
    const s = jobStatus(raw);
    expect(s.failed).toBe(2);
    expect(s.complete).toBe(false);
  });

  it('진행 중인 Job', () => {
    const raw = JSON.stringify({
      spec: { completions: 10 },
      status: { active: 3, succeeded: 4, failed: 0 },
    });
    const s = jobStatus(raw);
    expect(s.active).toBe(3);
    expect(s.complete).toBe(false);
  });
});

// ── CronJob ───────────────────────────────────────────────────────────────────

describe('cronJobStatus', () => {
  it('활성 잡 수·스케줄·lastScheduleTime 반환', () => {
    const raw = JSON.stringify({
      spec: { schedule: '*/5 * * * *', suspend: false },
      status: {
        active: [{ name: 'job-1' }, { name: 'job-2' }],
        lastScheduleTime: '2024-06-01T12:00:00Z',
      },
    });
    const s = cronJobStatus(raw);
    expect(s.active).toBe(2);
    expect(s.schedule).toBe('*/5 * * * *');
    expect(s.lastScheduleTime).toBe('2024-06-01T12:00:00Z');
    expect(s.suspended).toBe(false);
  });

  it('suspend: true 반환', () => {
    const raw = JSON.stringify({ spec: { schedule: '@daily', suspend: true }, status: {} });
    expect(cronJobStatus(raw).suspended).toBe(true);
  });
});

// ── Container specs ───────────────────────────────────────────────────────────

describe('containerSpecs', () => {
  it('컨테이너 이름·이미지·포트·리소스 파싱', () => {
    const raw = JSON.stringify({
      spec: {
        containers: [
          {
            name: 'app',
            image: 'nginx:1.25',
            ports: [{ containerPort: 80, protocol: 'TCP', name: 'http' }],
            resources: {
              requests: { cpu: '100m', memory: '128Mi' },
              limits: { cpu: '500m', memory: '512Mi' },
            },
          },
        ],
      },
    });
    const specs = containerSpecs(raw);
    expect(specs).toHaveLength(1);
    expect(specs[0].name).toBe('app');
    expect(specs[0].ports[0].containerPort).toBe(80);
    expect(specs[0].resources.requestsCpu).toBe('100m');
    expect(specs[0].resources.limitsMemory).toBe('512Mi');
  });

  it('빈 컨테이너 목록 반환', () => {
    expect(containerSpecs(JSON.stringify({ spec: {} }))).toHaveLength(0);
  });
});
