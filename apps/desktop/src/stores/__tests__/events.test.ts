import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

const mockWatchK8sEvents = vi.fn();
const mockStopEventsWatch = vi.fn();

vi.mock('@kide/bindings', () => ({
  commands: {
    watchK8sEvents: mockWatchK8sEvents,
    stopEventsWatch: mockStopEventsWatch,
  },
  events: {
    clusterStatusChanged: { listen: vi.fn().mockResolvedValue(() => {}) },
  },
}));

vi.mock('@tauri-apps/api/core', () => ({
  Channel: class {
    onmessage: ((msg: unknown) => void) | null = null;
  },
}));

describe('useEventsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('초기 상태 — idle, 이벤트 없음', async () => {
    const { useEventsStore } = await import('../events');
    const store = useEventsStore();

    expect(store.streamState).toBe('idle');
    expect(store.events).toHaveLength(0);
    expect(store.follow).toBe(true);
    expect(store.errorMessage).toBeNull();
  });

  it('startWatch — streaming 상태로 전환하고 watchId 설정', async () => {
    const { useEventsStore } = await import('../events');
    const store = useEventsStore();
    mockWatchK8sEvents.mockResolvedValue('watch-1');

    await store.startWatch('cluster-1', null);

    expect(store.streamState).toBe('streaming');
    expect(store.watchId).toBe('watch-1');
    expect(store.errorMessage).toBeNull();
  });

  it('startWatch — IPC 오류 시 error 상태로 전환', async () => {
    const { useEventsStore } = await import('../events');
    const store = useEventsStore();
    mockWatchK8sEvents.mockRejectedValue(new Error('connection lost'));

    await store.startWatch('cluster-1', null);

    expect(store.streamState).toBe('error');
    expect(store.errorMessage).toBe('connection lost');
  });

  it('stopWatch — watchId가 없으면 아무것도 하지 않음', async () => {
    const { useEventsStore } = await import('../events');
    const store = useEventsStore();

    await store.stopWatch();

    expect(mockStopEventsWatch).not.toHaveBeenCalled();
  });

  it('stopWatch — 활성 watch를 stopped로 전환', async () => {
    const { useEventsStore } = await import('../events');
    const store = useEventsStore();
    mockWatchK8sEvents.mockResolvedValue('watch-2');
    mockStopEventsWatch.mockResolvedValue(undefined);

    await store.startWatch('cluster-1', 'default');
    await store.stopWatch();

    expect(store.streamState).toBe('stopped');
    expect(store.watchId).toBeNull();
    expect(mockStopEventsWatch).toHaveBeenCalledWith('watch-2');
  });

  it('clear — 모든 상태 초기화', async () => {
    const { useEventsStore } = await import('../events');
    const store = useEventsStore();
    mockWatchK8sEvents.mockResolvedValue('watch-3');

    await store.startWatch('cluster-1', null);
    store.clear();

    expect(store.streamState).toBe('idle');
    expect(store.events).toHaveLength(0);
    expect(store.watchId).toBeNull();
    expect(store.errorMessage).toBeNull();
    expect(store.follow).toBe(true);
  });
});
