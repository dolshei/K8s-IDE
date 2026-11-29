import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import type { ResourceKindInfo } from '../../api/resource';

const mockListKinds = vi.fn();
const mockSubscribe = vi.fn();
const mockUnsubscribe = vi.fn();

vi.mock('@kide/bindings', () => ({
  commands: {
    listKinds: mockListKinds,
    subscribeResourceList: mockSubscribe,
    unsubscribeResourceList: mockUnsubscribe,
  },
  events: {
    resourceEvent: { listen: vi.fn().mockResolvedValue(() => {}) },
  },
}));

const podKind: ResourceKindInfo = {
  group: '',
  version: 'v1',
  kind: 'Pod',
  plural: 'pods',
  namespaced: true,
  verbs: ['list', 'watch'],
  printerColumns: [],
};

describe('useResourceStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    mockSubscribe.mockResolvedValue('sub-1');
    mockUnsubscribe.mockResolvedValue(null);
  });

  it('loadKinds — 실제 IPC로 사용 중인 클러스터의 종류를 불러옴', async () => {
    const { useResourceStore } = await import('../resources');
    const store = useResourceStore();
    mockListKinds.mockResolvedValue([podKind]);

    await store.loadKinds('cluster-a');

    expect(mockListKinds).toHaveBeenCalledWith('cluster-a');
    expect(store.kinds).toEqual([podKind]);
  });

  it('selectKind — 불러온 클러스터 id로 watch를 시작', async () => {
    const { useResourceStore } = await import('../resources');
    const store = useResourceStore();
    mockListKinds.mockResolvedValue([podKind]);

    await store.loadKinds('cluster-a');
    await store.selectKind(podKind);

    expect(mockSubscribe).toHaveBeenCalledWith(expect.objectContaining({ clusterId: 'cluster-a', kind: 'Pod' }));
  });

  it('loadKinds — 클러스터가 바뀌면 이전 선택과 watch를 정리', async () => {
    const { useResourceStore } = await import('../resources');
    const store = useResourceStore();
    mockListKinds.mockResolvedValue([podKind]);

    await store.loadKinds('cluster-a');
    await store.selectKind(podKind);
    await store.loadKinds('cluster-b');

    expect(mockUnsubscribe).toHaveBeenCalledWith('sub-1');
    expect(store.selectedKind).toBeNull();
  });

  it('loadKinds — 실패하면 errorMessage에 기록', async () => {
    const { useResourceStore } = await import('../resources');
    const store = useResourceStore();
    mockListKinds.mockRejectedValue(new Error('discovery failed'));

    await store.loadKinds('cluster-a');

    expect(store.errorMessage).toBe('discovery failed');
    expect(store.kinds).toEqual([]);
  });
});
