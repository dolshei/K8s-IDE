import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import type { ClusterInfo } from '../../api/cluster';

const mockListClusters = vi.fn();
const mockConnect = vi.fn();
const mockDisconnect = vi.fn();
const mockImportKubeconfig = vi.fn();
const mockRemoveCluster = vi.fn();
const mockUpdateClusterMeta = vi.fn();

vi.mock('@kide/bindings', () => ({
  commands: {
    listClusters: mockListClusters,
    connect: mockConnect,
    disconnect: mockDisconnect,
    importKubeconfig: mockImportKubeconfig,
    removeCluster: mockRemoveCluster,
    updateClusterMeta: mockUpdateClusterMeta,
    listPods: vi.fn(),
  },
  events: {
    clusterStatusChanged: { listen: vi.fn().mockResolvedValue(() => {}) },
  },
}));

const makeCluster = (id: string): ClusterInfo => ({
  id,
  name: `Cluster ${id}`,
  server: `https://k8s-${id}.example.com`,
  authKind: { type: 'Certificate' },
  color: null,
  favorite: false,
  kubeconfigPath: `/home/.kube/config`,
  contextName: `ctx-${id}`,
});

describe('useClusterStore', () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    const { useClusterStore } = await import('../cluster');
    useClusterStore();
  });

  it('fetchClusters — 목록을 로드하고 loadState를 loaded로 전환', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    const clusters = [makeCluster('a'), makeCluster('b')];
    mockListClusters.mockResolvedValue(clusters);

    await store.fetchClusters();

    expect(store.clusters).toEqual(clusters);
    expect(store.loadState).toBe('loaded');
    expect(store.errorMessage).toBeNull();
  });

  it('fetchClusters — 오류 시 loadState를 error로 전환', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockRejectedValue(new Error('DB error'));

    await store.fetchClusters();

    expect(store.loadState).toBe('error');
    expect(store.errorMessage).toBe('DB error');
  });

  it('connect — Connecting 상태로 즉시 전환 후 IPC 호출', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockConnect.mockResolvedValue(null);

    const connectPromise = store.connect('cluster-1');
    expect(store.statusOf('cluster-1').type).toBe('Connecting');

    await connectPromise;
    expect(mockConnect).toHaveBeenCalledWith('cluster-1');
  });

  it('connect — IPC 실패 시 Error 상태로 전환', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockConnect.mockRejectedValue(new Error('connection refused'));

    await store.connect('cluster-1');

    const status = store.statusOf('cluster-1');
    expect(status.type).toBe('Error');
  });

  it('disconnect — Disconnected 상태로 전환', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockDisconnect.mockResolvedValue(null);

    store.handleStatusChanged('cluster-1', { type: 'Connected', version: 'v1.28.0' });
    await store.disconnect('cluster-1');

    expect(store.statusOf('cluster-1').type).toBe('Disconnected');
  });

  it('handleStatusChanged — 상태 갱신 및 Connected 시 activeClusterId 설정', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();

    store.handleStatusChanged('cluster-1', { type: 'Connected', version: 'v1.28.0' });

    expect(store.statusOf('cluster-1')).toEqual({ type: 'Connected', version: 'v1.28.0' });
    expect(store.activeClusterId).toBe('cluster-1');
  });

  it('statusOf — 등록되지 않은 클러스터는 Disconnected 반환', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();

    expect(store.statusOf('unknown').type).toBe('Disconnected');
  });

  it('removeCluster — 목록에서 제거 및 active 초기화', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockRemoveCluster.mockResolvedValue(null);

    store.$patch({ clusters: [makeCluster('a'), makeCluster('b')], activeClusterId: 'a' });
    await store.removeCluster('a');

    expect(store.clusters.map((c: ClusterInfo) => c.id)).toEqual(['b']);
    expect(store.activeClusterId).toBeNull();
  });

  it('updateClusterMeta — 목록 내 항목 갱신', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    const updated = makeCluster('a');
    updated.color = '#ff0000';
    updated.favorite = true;
    mockUpdateClusterMeta.mockResolvedValue(updated);

    store.$patch({ clusters: [makeCluster('a')] });
    await store.updateClusterMeta('a', '#ff0000', true);

    const cluster = store.clusters.find((c: ClusterInfo) => c.id === 'a');
    expect(cluster?.color).toBe('#ff0000');
    expect(cluster?.favorite).toBe(true);
  });

  it('hasNoClusters — 목록을 불러오기 전에는 false', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();

    expect(store.loadState).toBe('idle');
    expect(store.hasNoClusters).toBe(false);
    expect(store.hasClusters).toBe(false);
  });

  it('hasNoClusters — 등록된 클러스터가 없으면 true', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockResolvedValue([]);

    await store.fetchClusters();

    expect(store.hasNoClusters).toBe(true);
    expect(store.hasClusters).toBe(false);
  });

  it('hasClusters — 클러스터가 하나 이상이면 true', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockResolvedValue([makeCluster('a')]);

    await store.fetchClusters();

    expect(store.hasClusters).toBe(true);
    expect(store.hasNoClusters).toBe(false);
  });

  it('hasNoClusters — 목록 조회 오류는 미등록으로 보지 않음', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockRejectedValue(new Error('DB error'));

    await store.fetchClusters();

    expect(store.hasNoClusters).toBe(false);
  });

  it('removeCluster — 마지막 클러스터를 지우면 hasNoClusters가 true', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockResolvedValue([makeCluster('a')]);
    mockRemoveCluster.mockResolvedValue(null);

    await store.fetchClusters();
    await store.removeCluster('a');

    expect(store.hasNoClusters).toBe(true);
  });

  it('ensureLoaded — 동시에 호출해도 IPC는 한 번만 호출', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockResolvedValue([]);

    await Promise.all([store.ensureLoaded(), store.ensureLoaded(), store.fetchClusters()]);

    expect(mockListClusters).toHaveBeenCalledTimes(1);
  });

  it('ensureLoaded — 이미 불러왔으면 다시 호출하지 않음', async () => {
    const { useClusterStore } = await import('../cluster');
    const store = useClusterStore();
    mockListClusters.mockResolvedValue([makeCluster('a')]);

    await store.ensureLoaded();
    await store.ensureLoaded();

    expect(mockListClusters).toHaveBeenCalledTimes(1);
  });
});
