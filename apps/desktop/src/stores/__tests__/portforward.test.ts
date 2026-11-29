import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import type { PortForwardInfo, PortForwardParams } from '../../api/portforward';

const mockStartPortForward = vi.fn();
const mockStopPortForward = vi.fn();
const mockListPortForwards = vi.fn();

vi.mock('@kide/bindings', () => ({
  commands: {
    startPortForward: mockStartPortForward,
    stopPortForward: mockStopPortForward,
    listPortForwards: mockListPortForwards,
  },
  events: {
    clusterStatusChanged: { listen: vi.fn().mockResolvedValue(() => {}) },
    portForwardStatusChanged: { listen: vi.fn().mockResolvedValue(() => {}) },
  },
}));

const makeParams = (name: string): PortForwardParams => ({
  clusterId: 'cluster-1',
  target: { type: 'pod', namespace: 'default', name },
  localPort: 8080,
  remotePort: 8080,
});

const makeSession = (id: string, name: string): PortForwardInfo => ({
  id,
  params: makeParams(name),
  status: 'active',
});

describe('usePortForwardStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('초기 상태 — 세션 없음', async () => {
    const { usePortForwardStore } = await import('../portforward');
    const store = usePortForwardStore();

    expect(store.sessions).toHaveLength(0);
    expect(store.activeClusterId).toBeNull();
  });

  it('load — 클러스터의 세션 목록 조회', async () => {
    const { usePortForwardStore } = await import('../portforward');
    const store = usePortForwardStore();
    const sessions = [makeSession('pf-1', 'my-pod')];
    mockListPortForwards.mockResolvedValue(sessions);

    await store.load('cluster-1');

    expect(store.sessions).toEqual(sessions);
    expect(store.activeClusterId).toBe('cluster-1');
  });

  it('start — 세션 추가 후 connecting 상태', async () => {
    const { usePortForwardStore } = await import('../portforward');
    const store = usePortForwardStore();
    mockStartPortForward.mockResolvedValue('pf-new');

    const id = await store.start(makeParams('my-pod'));

    expect(id).toBe('pf-new');
    expect(store.sessions).toHaveLength(1);
    expect(store.sessions[0].status).toBe('connecting');
  });

  it('stop — 세션 목록에서 제거', async () => {
    const { usePortForwardStore } = await import('../portforward');
    const store = usePortForwardStore();
    mockStopPortForward.mockResolvedValue(undefined);
    store.$patch({ sessions: [makeSession('pf-1', 'pod-a'), makeSession('pf-2', 'pod-b')] });

    await store.stop('pf-1');

    expect(store.sessions.map((s: PortForwardInfo) => s.id)).toEqual(['pf-2']);
  });

  it('handleStatusChanged — 세션 상태 갱신', async () => {
    const { usePortForwardStore } = await import('../portforward');
    const store = usePortForwardStore();
    store.$patch({ sessions: [makeSession('pf-1', 'pod-a')] });

    store.handleStatusChanged('pf-1', 'active');

    expect(store.sessions[0].status).toBe('active');
  });

  it('clear — 모든 상태 초기화', async () => {
    const { usePortForwardStore } = await import('../portforward');
    const store = usePortForwardStore();
    store.$patch({ sessions: [makeSession('pf-1', 'pod-a')], activeClusterId: 'cluster-1' });

    store.clear();

    expect(store.sessions).toHaveLength(0);
    expect(store.activeClusterId).toBeNull();
  });
});
