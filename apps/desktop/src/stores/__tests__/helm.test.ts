import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import type { HelmRelease } from '../../api/helm';

const mockHelmList = vi.fn();
const mockHelmInstall = vi.fn();
const mockHelmUninstall = vi.fn();
const mockHelmUpgrade = vi.fn();

vi.mock('@kide/bindings', () => ({
  commands: {
    helmList: mockHelmList,
    helmInstall: mockHelmInstall,
    helmUninstall: mockHelmUninstall,
    helmUpgrade: mockHelmUpgrade,
  },
  events: {
    clusterStatusChanged: { listen: vi.fn().mockResolvedValue(() => {}) },
  },
}));

const makeRelease = (name: string, namespace = 'default'): HelmRelease => ({
  name,
  namespace,
  chart: 'my-chart',
  chartVersion: '1.0.0',
  appVersion: '1.0.0',
  status: 'deployed',
  revision: 1,
  updated: new Date().toISOString(),
});

describe('useHelmStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('초기 상태는 릴리스 없음, idle', async () => {
    const { useHelmStore } = await import('../helm');
    const store = useHelmStore();
    expect(store.releases).toHaveLength(0);
    expect(store.loadState).toBe('idle');
    expect(store.errorMessage).toBeNull();
  });

  it('load: 릴리스 목록 로드 성공', async () => {
    const { useHelmStore } = await import('../helm');
    const releases = [makeRelease('nginx'), makeRelease('redis')];
    mockHelmList.mockResolvedValue(releases);

    const store = useHelmStore();
    await store.load('cluster-1', null);

    expect(store.loadState).toBe('ready');
    expect(store.releases).toHaveLength(2);
    expect(store.releases[0].name).toBe('nginx');
    expect(store.activeClusterId).toBe('cluster-1');
  });

  it('load: 오류 발생 시 error 상태', async () => {
    const { useHelmStore } = await import('../helm');
    mockHelmList.mockRejectedValue(new Error('helm not found'));

    const store = useHelmStore();
    await store.load('cluster-1', null);

    expect(store.loadState).toBe('error');
    expect(store.errorMessage).toBe('helm not found');
    expect(store.releases).toHaveLength(0);
  });

  it('uninstall: 릴리스 목록에서 제거', async () => {
    const { useHelmStore } = await import('../helm');
    const releases = [makeRelease('nginx'), makeRelease('redis')];
    mockHelmList.mockResolvedValue(releases);
    mockHelmUninstall.mockResolvedValue(undefined);

    const store = useHelmStore();
    await store.load('cluster-1', null);
    await store.uninstall('default', 'nginx');

    expect(store.releases).toHaveLength(1);
    expect(store.releases[0].name).toBe('redis');
  });

  it('upgrade: 릴리스 목록 업데이트', async () => {
    const { useHelmStore } = await import('../helm');
    const releases = [makeRelease('nginx')];
    mockHelmList.mockResolvedValue(releases);
    const upgraded = { ...makeRelease('nginx'), revision: 2, chartVersion: '1.1.0' };
    mockHelmUpgrade.mockResolvedValue(upgraded);

    const store = useHelmStore();
    await store.load('cluster-1', null);
    await store.upgrade({
      clusterId: 'cluster-1',
      namespace: 'default',
      releaseName: 'nginx',
      chart: 'my-chart',
      valuesYaml: null,
      install: false,
    });

    expect(store.releases[0].revision).toBe(2);
    expect(store.releases[0].chartVersion).toBe('1.1.0');
  });

  it('clear: 상태 초기화', async () => {
    const { useHelmStore } = await import('../helm');
    mockHelmList.mockResolvedValue([makeRelease('nginx')]);

    const store = useHelmStore();
    await store.load('cluster-1', null);
    store.clear();

    expect(store.releases).toHaveLength(0);
    expect(store.loadState).toBe('idle');
    expect(store.activeClusterId).toBeNull();
  });
});
