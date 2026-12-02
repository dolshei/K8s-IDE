import { describe, it, expect } from 'vitest';
import {
  defaultLogContainer,
  formatLogTimestamp,
  logStreamParams,
  podLogContainers,
  LIVE_TAIL_LINES,
  PREVIOUS_TAIL_LINES,
} from '../podLogs';

function pod(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    metadata: { name: 'web-0', namespace: 'default', ...(extra['metadata'] as object) },
    spec: {
      initContainers: [{ name: 'migrate' }],
      containers: [{ name: 'app' }, { name: 'sidecar' }],
    },
    status: {
      initContainerStatuses: [{ name: 'migrate', restartCount: 0, state: { terminated: { exitCode: 0 } } }],
      containerStatuses: [
        { name: 'app', restartCount: 3, lastState: { terminated: { exitCode: 1 } } },
        { name: 'sidecar', restartCount: 0, lastState: {} },
      ],
    },
    ...extra,
  });
}

describe('podLogContainers', () => {
  it('일반 컨테이너 먼저, init 컨테이너는 뒤에 나열한다', () => {
    expect(podLogContainers(pod()).map((c) => [c.name, c.init])).toEqual([
      ['app', false],
      ['sidecar', false],
      ['migrate', true],
    ]);
  });

  it('재시작했거나 lastState.terminated가 있으면 이전 로그가 있다', () => {
    const byName = Object.fromEntries(podLogContainers(pod()).map((c) => [c.name, c]));
    expect(byName['app']).toMatchObject({ restartCount: 3, hasPrevious: true });
    expect(byName['sidecar']).toMatchObject({ restartCount: 0, hasPrevious: false });
    expect(byName['migrate']?.hasPrevious).toBe(false);

    const onlyLastState = JSON.stringify({
      spec: { containers: [{ name: 'app' }] },
      status: { containerStatuses: [{ name: 'app', restartCount: 0, lastState: { terminated: {} } }] },
    });
    expect(podLogContainers(onlyLastState)[0]?.hasPrevious).toBe(true);
  });

  it('상태가 아직 없는 Pending 파드도 spec의 컨테이너를 나열한다', () => {
    const pending = JSON.stringify({ spec: { containers: [{ name: 'app' }] }, status: { phase: 'Pending' } });
    expect(podLogContainers(pending)).toEqual([
      { name: 'app', init: false, restartCount: 0, hasPrevious: false },
    ]);
  });

  it('잘못된 JSON이면 빈 목록', () => {
    expect(podLogContainers('{not json')).toEqual([]);
  });
});

describe('defaultLogContainer', () => {
  it('default-container 주석이 있으면 그 컨테이너', () => {
    const raw = pod({
      metadata: { annotations: { 'kubectl.kubernetes.io/default-container': 'sidecar' } },
    });
    expect(defaultLogContainer(raw, podLogContainers(raw))).toBe('sidecar');
  });

  it('주석이 없거나 없는 이름이면 첫 일반 컨테이너', () => {
    const raw = pod({ metadata: { annotations: { 'kubectl.kubernetes.io/default-container': 'gone' } } });
    expect(defaultLogContainer(raw, podLogContainers(raw))).toBe('app');
    expect(defaultLogContainer(pod(), podLogContainers(pod()))).toBe('app');
  });

  it('컨테이너가 없으면 null', () => {
    expect(defaultLogContainer('{}', [])).toBeNull();
  });
});

describe('logStreamParams', () => {
  it('실시간: follow, previous 아님', () => {
    expect(logStreamParams('live')).toMatchObject({
      follow: true,
      previous: false,
      timestamps: true,
      tailLines: LIVE_TAIL_LINES,
    });
  });

  it('이전 로그: previous=true, follow 아님', () => {
    expect(logStreamParams('previous')).toMatchObject({
      follow: false,
      previous: true,
      timestamps: true,
      tailLines: PREVIOUS_TAIL_LINES,
    });
  });
});

describe('formatLogTimestamp', () => {
  it('나노초 RFC3339를 HH:MM:SS.mmm으로', () => {
    expect(formatLogTimestamp('2026-12-02T13:37:26.123456789Z')).toBe('13:37:26.123');
  });

  it('소수부가 짧거나 없으면 0으로 채운다', () => {
    expect(formatLogTimestamp('2026-12-02T13:37:26.5Z')).toBe('13:37:26.500');
    expect(formatLogTimestamp('2026-12-02T13:37:26Z')).toBe('13:37:26.000');
  });

  it('형식이 아니면 그대로', () => {
    expect(formatLogTimestamp('n/a')).toBe('n/a');
  });
});

describe('podLogs i18n', () => {
  it('ko와 en의 키가 같다', async () => {
    const ko = (await import('../../../i18n/ko')).default;
    const en = (await import('../../../i18n/en')).default;
    expect(Object.keys(ko.podLogs).sort()).toEqual(Object.keys(en.podLogs).sort());
  });
});
