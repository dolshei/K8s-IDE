import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

// ── Mock tauri bindings ───────────────────────────────────────────────────────

type ListenerFn = (event: { payload: unknown }) => void;

let capturedListener: ListenerFn | null = null;

const mockSubscribe = vi.fn();
const mockUnsubscribe = vi.fn();
const mockListen = vi.fn((fn: ListenerFn) => {
  capturedListener = fn;
  return Promise.resolve(() => { capturedListener = null; });
});

vi.mock('@kide/bindings', () => ({
  commands: {
    subscribeResourceList: mockSubscribe,
    unsubscribeResourceList: mockUnsubscribe,
  },
  events: {
    resourceEvent: { listen: mockListen },
    clusterStatusChanged: { listen: vi.fn().mockResolvedValue(() => {}) },
  },
}));

vi.mock('@tauri-apps/api/core', () => ({
  Channel: class {
    onmessage: ((msg: unknown) => void) | null = null;
  },
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeObj(uid: string, name = uid) {
  return {
    uid,
    name,
    namespace: 'default',
    resourceVersion: '1',
    creationTimestamp: null,
    labels: [],
    rawJson: JSON.stringify({ metadata: { name, uid } }),
  };
}

function emit(payload: unknown) {
  capturedListener?.({ payload });
}

const REF: import('../../api/resource').ResourceRef = {
  clusterId: 'c1',
  group: '',
  version: 'v1',
  kind: 'Pod',
  namespace: null,
  name: null,
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('useWatchCache', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    capturedListener = null;
    vi.clearAllMocks();
  });

  it('초기 상태 — idle, 행 없음', async () => {
    const { useWatchCache } = await import('../useWatchCache');
    const cache = useWatchCache();

    expect(cache.state.value).toBe('idle');
    expect(cache.rows.value).toHaveLength(0);
  });

  it('start() — syncing 상태로 전환 후 SYNCED 이벤트에 live로 전환', async () => {
    const { useWatchCache } = await import('../useWatchCache');
    const cache = useWatchCache();
    const subId = 'sub-1';
    mockSubscribe.mockResolvedValue(subId);
    mockUnsubscribe.mockResolvedValue(undefined);

    await cache.start(REF);
    expect(cache.state.value).toBe('syncing');

    emit({ type: 'SYNCED', subscriptionId: subId });
    expect(cache.state.value).toBe('live');
  });

  it('SYNCED 전에 ADDED 이벤트는 버퍼에 모여 한 번에 반영', async () => {
    const { useWatchCache } = await import('../useWatchCache');
    const cache = useWatchCache();
    const subId = 'sub-2';
    mockSubscribe.mockResolvedValue(subId);
    mockUnsubscribe.mockResolvedValue(undefined);

    await cache.start(REF);

    emit({ type: 'ADDED', subscriptionId: subId, object: makeObj('uid-1') });
    emit({ type: 'ADDED', subscriptionId: subId, object: makeObj('uid-2') });
    // 아직 SYNCED 전이므로 rows에 반영되지 않음
    expect(cache.rows.value).toHaveLength(0);

    emit({ type: 'SYNCED', subscriptionId: subId });
    expect(cache.rows.value).toHaveLength(2);
    expect(cache.state.value).toBe('live');
  });

  it('live 중 ADDED/MODIFIED/DELETED 이벤트 처리', async () => {
    const { useWatchCache } = await import('../useWatchCache');
    const cache = useWatchCache();
    const subId = 'sub-3';
    mockSubscribe.mockResolvedValue(subId);
    mockUnsubscribe.mockResolvedValue(undefined);

    await cache.start(REF);
    emit({ type: 'SYNCED', subscriptionId: subId });

    emit({ type: 'ADDED', subscriptionId: subId, object: makeObj('uid-a') });
    emit({ type: 'ADDED', subscriptionId: subId, object: makeObj('uid-b') });
    emit({ type: 'MODIFIED', subscriptionId: subId, object: { ...makeObj('uid-a'), name: 'updated' } });
    emit({ type: 'DELETED', subscriptionId: subId, uid: 'uid-b' });

    // microtask flush
    await Promise.resolve();

    expect(cache.rows.value).toHaveLength(1);
    expect(cache.rows.value[0]!.name).toBe('updated');
  });

  it('다른 subscriptionId 이벤트는 무시', async () => {
    const { useWatchCache } = await import('../useWatchCache');
    const cache = useWatchCache();
    const subId = 'sub-4';
    mockSubscribe.mockResolvedValue(subId);
    mockUnsubscribe.mockResolvedValue(undefined);

    await cache.start(REF);
    emit({ type: 'SYNCED', subscriptionId: subId });

    emit({ type: 'ADDED', subscriptionId: 'other-sub', object: makeObj('uid-x') });
    await Promise.resolve();

    expect(cache.rows.value).toHaveLength(0);
  });

  it('stop() — 상태 초기화 및 unsubscribe 호출', async () => {
    const { useWatchCache } = await import('../useWatchCache');
    const cache = useWatchCache();
    const subId = 'sub-5';
    mockSubscribe.mockResolvedValue(subId);
    mockUnsubscribe.mockResolvedValue(undefined);

    await cache.start(REF);
    emit({ type: 'SYNCED', subscriptionId: subId });
    emit({ type: 'ADDED', subscriptionId: subId, object: makeObj('uid-1') });
    await Promise.resolve();

    await cache.stop();

    expect(cache.state.value).toBe('idle');
    expect(cache.rows.value).toHaveLength(0);
    expect(mockUnsubscribe).toHaveBeenCalledWith(subId);
  });
});
