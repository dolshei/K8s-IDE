import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import type { ResourceObject } from '../../api/resource';

const mockSubscribe = vi.fn();
const mockUnsubscribe = vi.fn();
let emit: ((event: { payload: unknown }) => void) | null = null;

vi.mock('@kide/bindings', () => ({
  commands: {
    subscribeResourceList: mockSubscribe,
    unsubscribeResourceList: mockUnsubscribe,
  },
  events: {
    resourceEvent: {
      listen: vi.fn((cb: (event: { payload: unknown }) => void) => {
        emit = cb;
        return Promise.resolve(() => {
          emit = null;
        });
      }),
    },
  },
}));

const podJson = (ready: boolean, restarts: number, phase = 'Running') =>
  JSON.stringify({
    metadata: { name: 'p' },
    status: {
      phase,
      containerStatuses: [{ name: 'c', ready, restartCount: restarts, state: { running: {} } }],
    },
  });

const makePod = (name: string, namespace: string, rawJson: string): ResourceObject => ({
  name,
  namespace,
  uid: `${namespace}/${name}`,
  resourceVersion: '1',
  creationTimestamp: null,
  labels: [],
  rawJson,
});

describe('usePodStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    emit = null;
  });

  it('toPodInfo — 원본 JSON에서 상태·준비·재시작 수를 계산', async () => {
    const { toPodInfo } = await import('../pod');
    expect(toPodInfo(makePod('web', 'default', podJson(true, 2)))).toEqual({
      name: 'web',
      namespace: 'default',
      phase: 'Running',
      ready: 1,
      total: 1,
      restarts: 2,
    });
  });

  it('watchCluster — 선택한 클러스터의 Pod를 watch하고 목록을 정렬', async () => {
    const { usePodStore } = await import('../pod');
    const store = usePodStore();
    mockSubscribe.mockResolvedValue('sub-1');

    await store.watchCluster('cluster-a');

    expect(mockSubscribe).toHaveBeenCalledWith({
      clusterId: 'cluster-a',
      group: '',
      version: 'v1',
      kind: 'Pod',
      namespace: null,
      name: null,
    });
    expect(store.loadState).toBe('loading');

    emit?.({ payload: { type: 'ADDED', subscriptionId: 'sub-1', object: makePod('b', 'kube-system', podJson(true, 0)) } });
    emit?.({ payload: { type: 'ADDED', subscriptionId: 'sub-1', object: makePod('a', 'default', podJson(false, 1)) } });
    emit?.({ payload: { type: 'SYNCED', subscriptionId: 'sub-1' } });

    expect(store.loadState).toBe('loaded');
    expect(store.pods.map((p) => `${p.namespace}/${p.name}`)).toEqual(['default/a', 'kube-system/b']);
  });

  it('watchCluster — 구독 실패는 error 상태로 전환', async () => {
    const { usePodStore } = await import('../pod');
    const store = usePodStore();
    mockSubscribe.mockRejectedValue(new Error('not connected'));

    await store.watchCluster('cluster-a');

    expect(store.loadState).toBe('error');
    expect(store.errorMessage).toBe('not connected');
  });

  it('clear — 구독을 해제하고 idle로 돌아감', async () => {
    const { usePodStore } = await import('../pod');
    const store = usePodStore();
    mockSubscribe.mockResolvedValue('sub-1');
    mockUnsubscribe.mockResolvedValue(null);

    await store.watchCluster('cluster-a');
    await store.clear();

    expect(mockUnsubscribe).toHaveBeenCalledWith('sub-1');
    expect(store.loadState).toBe('idle');
    expect(store.clusterId).toBeNull();
  });
});
