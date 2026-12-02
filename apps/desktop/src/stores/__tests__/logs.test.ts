import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

const mockStreamLogs = vi.fn();
const mockStopStream = vi.fn();

vi.mock('@kide/bindings', () => ({
  commands: {
    streamLogs: mockStreamLogs,
    stopStream: mockStopStream,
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

describe('useLogsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('초기 상태 — idle, 라인 없음', async () => {
    const { useLogsStore } = await import('../logs');
    const store = useLogsStore();

    expect(store.state).toBe('idle');
    expect(store.lines).toHaveLength(0);
    expect(store.filteredLines).toHaveLength(0);
    expect(store.errorMessage).toBeNull();
    expect(store.searchQuery).toBe('');
    expect(store.useRegex).toBe(false);
    expect(store.follow).toBe(true);
  });

  it('clear() — 모든 상태 초기화', async () => {
    const { useLogsStore } = await import('../logs');
    const store = useLogsStore();
    // Simulate some state
    store.searchQuery = 'error';
    store.follow = false;
    store.clear();

    expect(store.state).toBe('idle');
    expect(store.lines).toHaveLength(0);
    expect(store.searchQuery).toBe('');
    expect(store.errorMessage).toBeNull();
    expect(store.sessionId).toBeNull();
  });

  describe('filteredLines', () => {
    it('쿼리 없으면 전체 라인 반환', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      store.lines.push(
        { id: 1, raw: 'hello world', timestamp: null },
        { id: 2, raw: 'error: boom', timestamp: null },
      );
      expect(store.filteredLines).toHaveLength(2);
    });

    it('텍스트 검색 — 대소문자 무시', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      store.lines.push(
        { id: 1, raw: 'INFO: server started', timestamp: null },
        { id: 2, raw: 'ERROR: connection refused', timestamp: null },
        { id: 3, raw: 'info: health ok', timestamp: null },
      );
      store.searchQuery = 'info';
      expect(store.filteredLines).toHaveLength(2);
    });

    it('텍스트 검색 — 매치 없으면 빈 배열', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      store.lines.push({ id: 1, raw: 'hello world', timestamp: null });
      store.searchQuery = 'xyz_not_found';
      expect(store.filteredLines).toHaveLength(0);
    });

    it('정규식 모드 — 패턴 매칭', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      store.lines.push(
        { id: 1, raw: 'Error[404]: not found', timestamp: null },
        { id: 2, raw: 'Error[500]: internal error', timestamp: null },
        { id: 3, raw: 'info: ok', timestamp: null },
      );
      store.useRegex = true;
      store.searchQuery = 'Error\\[\\d+\\]';
      expect(store.filteredLines).toHaveLength(2);
    });

    it('정규식 모드 — 잘못된 패턴이면 전체 라인 반환', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      store.lines.push(
        { id: 1, raw: 'line1', timestamp: null },
        { id: 2, raw: 'line2', timestamp: null },
      );
      store.useRegex = true;
      store.searchQuery = '[invalid';
      // M6-03 이전 구현: invalid regex → 전체 반환
      expect(store.filteredLines).toHaveLength(2);
    });

    it('쿼리 초기화 시 전체 반환', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      store.lines.push(
        { id: 1, raw: 'alpha', timestamp: null },
        { id: 2, raw: 'beta', timestamp: null },
      );
      store.searchQuery = 'alpha';
      expect(store.filteredLines).toHaveLength(1);
      store.searchQuery = '';
      expect(store.filteredLines).toHaveLength(2);
    });
  });

  it('startStream — IPC 오류 시 error 상태', async () => {
    const { useLogsStore } = await import('../logs');
    const store = useLogsStore();
    mockStreamLogs.mockRejectedValue(new Error('pod not found'));

    await store.startStream('c1', 'default', 'my-pod', 'main', { follow: true, previous: false, timestamps: false });

    expect(store.state).toBe('error');
    expect(store.errorMessage).toBe('pod not found');
  });

  it('stopStream — sessionId 없으면 아무것도 하지 않음', async () => {
    const { useLogsStore } = await import('../logs');
    const store = useLogsStore();

    await store.stopStream();

    expect(mockStopStream).not.toHaveBeenCalled();
  });

  describe('스트림 수명주기', () => {
    type OnData = (payload: { lines: string[] }) => void;
    let onData: OnData | null;

    beforeEach(() => {
      onData = null;
      mockStreamLogs.mockImplementation(
        (_c: string, _n: string, _p: string, _ct: string, _params: unknown, ch: { onmessage: OnData }) => {
          onData = (payload) => ch.onmessage(payload);
          return Promise.resolve('s1');
        },
      );
      mockStopStream.mockResolvedValue(null);
    });

    it('줄을 받고, 빈 배치가 오면 ended', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      await store.startStream('c1', 'default', 'p', 'app', { follow: false, previous: true, timestamps: true });

      expect(store.state).toBe('streaming');
      expect(store.sessionId).toBe('s1');
      onData!({ lines: ['2026-12-02T13:37:26.123456789Z hello', 'plain'] });
      expect(store.lines.map((l) => [l.raw, l.timestamp])).toEqual([
        ['hello', '2026-12-02T13:37:26.123456789Z'],
        ['plain', null],
      ]);

      onData!({ lines: [] });
      expect(store.state).toBe('ended');
    });

    it('정지 후 늦게 도착한 줄은 무시한다', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      await store.startStream('c1', 'default', 'p', 'app', { follow: true, previous: false, timestamps: true });
      const stale = onData!;

      await store.stopStream();
      expect(mockStopStream).toHaveBeenCalledWith('s1');
      expect(store.state).toBe('stopped');

      stale({ lines: ['late'] });
      expect(store.lines).toHaveLength(0);
    });

    it('close()는 세션을 정리하고 idle로 되돌린다', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      await store.startStream('c1', 'default', 'p', 'app', { follow: true, previous: false, timestamps: true });
      onData!({ lines: ['a'] });

      await store.close();
      expect(mockStopStream).toHaveBeenCalledWith('s1');
      expect(store.state).toBe('idle');
      expect(store.lines).toHaveLength(0);
      expect(store.sessionId).toBeNull();
    });

    it('clearLines()는 줄만 지우고 스트림은 유지한다', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      await store.startStream('c1', 'default', 'p', 'app', { follow: true, previous: false, timestamps: true });
      onData!({ lines: ['a'] });

      store.clearLines();
      expect(store.lines).toHaveLength(0);
      onData!({ lines: ['b'] });
      expect(store.lines.map((l) => l.raw)).toEqual(['b']);
      expect(store.state).toBe('streaming');
    });

    it('IPC 오류 객체의 message를 보여 준다', async () => {
      const { useLogsStore } = await import('../logs');
      const store = useLogsStore();
      mockStreamLogs.mockRejectedValue({
        code: 'Internal',
        message: 'previous terminated container "app" in pod "p" not found',
      });
      await store.startStream('c1', 'default', 'p', 'app', { follow: false, previous: true, timestamps: true });
      expect(store.state).toBe('error');
      expect(store.errorMessage).toBe('previous terminated container "app" in pod "p" not found');
    });
  });
});
