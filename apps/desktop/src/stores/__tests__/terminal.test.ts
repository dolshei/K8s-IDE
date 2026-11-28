import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useTerminalStore } from '../terminal';

describe('useTerminalStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('초기 상태는 탭 없음, 패널 닫힘', () => {
    const store = useTerminalStore();
    expect(store.tabs).toHaveLength(0);
    expect(store.activeTabId).toBeNull();
    expect(store.isOpen).toBe(false);
    expect(store.activeTab).toBeNull();
  });

  it('addShellTab: 탭 추가 후 패널 열림, activeTabId 설정', () => {
    const store = useTerminalStore();
    const id = store.addShellTab('cluster-1');
    expect(store.tabs).toHaveLength(1);
    expect(store.tabs[0].type).toBe('shell');
    expect(store.tabs[0].clusterId).toBe('cluster-1');
    expect(store.activeTabId).toBe(id);
    expect(store.isOpen).toBe(true);
    expect(store.activeTab?.id).toBe(id);
  });

  it('addShellTab: 커스텀 타이틀 설정', () => {
    const store = useTerminalStore();
    store.addShellTab(null, 'My Shell');
    expect(store.tabs[0].title).toBe('My Shell');
  });

  it('addExecTab: exec 탭 추가, podName/container 저장', () => {
    const store = useTerminalStore();
    const id = store.addExecTab('c1', 'default', 'my-pod', 'main', ['sh']);
    expect(store.tabs[0].type).toBe('exec');
    expect(store.tabs[0].podName).toBe('my-pod');
    expect(store.tabs[0].container).toBe('main');
    expect(store.tabs[0].title).toBe('my-pod/main');
    expect(store.activeTabId).toBe(id);
  });

  it('closeTab: 마지막 탭 닫으면 패널도 닫힘', () => {
    const store = useTerminalStore();
    const id = store.addShellTab(null);
    store.closeTab(id);
    expect(store.tabs).toHaveLength(0);
    expect(store.activeTabId).toBeNull();
    expect(store.isOpen).toBe(false);
  });

  it('closeTab: 중간 탭 닫으면 이전 탭이 active', () => {
    const store = useTerminalStore();
    const id1 = store.addShellTab(null);
    const id2 = store.addShellTab(null);
    store.closeTab(id2);
    expect(store.activeTabId).toBe(id1);
    expect(store.isOpen).toBe(true);
  });

  it('setActiveTab: 존재하지 않는 탭은 무시', () => {
    const store = useTerminalStore();
    const id = store.addShellTab(null);
    store.setActiveTab('nonexistent');
    expect(store.activeTabId).toBe(id);
  });

  it('open/close: 패널 상태 직접 제어', () => {
    const store = useTerminalStore();
    store.open();
    expect(store.isOpen).toBe(true);
    store.close();
    expect(store.isOpen).toBe(false);
  });
});
