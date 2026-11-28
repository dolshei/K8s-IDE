import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { ref } from 'vue';
import { parseSearch, useNavigationStore } from '../useNavigationStore';
import { useResourceFilter } from '../useResourceFilter';
import type { ResourceObject } from '../../../api/resource';

// ── parseSearch ──────────────────────────────────────────────────────────────

describe('parseSearch', () => {
  it('빈 문자열은 빈 필터 반환', () => {
    const r = parseSearch('');
    expect(r.nameFilter).toBe('');
    expect(r.labelSelectors).toEqual({});
  });

  it('순수 텍스트는 nameFilter로', () => {
    const r = parseSearch('nginx');
    expect(r.nameFilter).toBe('nginx');
    expect(r.labelSelectors).toEqual({});
  });

  it('key=value는 labelSelectors로', () => {
    const r = parseSearch('app=web');
    expect(r.nameFilter).toBe('');
    expect(r.labelSelectors).toEqual({ app: 'web' });
  });

  it('혼합: 텍스트 + 레이블', () => {
    const r = parseSearch('nginx app=web env=prod');
    expect(r.nameFilter).toBe('nginx');
    expect(r.labelSelectors).toEqual({ app: 'web', env: 'prod' });
  });

  it('여러 단어 name 필터', () => {
    const r = parseSearch('my-service app=backend');
    expect(r.nameFilter).toBe('my-service');
    expect(r.labelSelectors).toEqual({ app: 'backend' });
  });

  it('공백만 있으면 빈 필터', () => {
    const r = parseSearch('   ');
    expect(r.nameFilter).toBe('');
    expect(r.labelSelectors).toEqual({});
  });
});

// ── useNavigationStore ───────────────────────────────────────────────────────

describe('useNavigationStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('초기 상태: 선택된 네임스페이스 없음', () => {
    const store = useNavigationStore();
    store.setActiveCluster('cluster-1');
    expect(store.selectedNamespaces).toEqual([]);
  });

  it('toggleNamespace — 추가', () => {
    const store = useNavigationStore();
    store.toggleNamespace('cluster-1', 'default');
    expect(store.selectedNamespacesByCluster['cluster-1']).toContain('default');
  });

  it('toggleNamespace — 제거', () => {
    const store = useNavigationStore();
    store.toggleNamespace('cluster-1', 'default');
    store.toggleNamespace('cluster-1', 'default');
    expect(store.selectedNamespacesByCluster['cluster-1']).not.toContain('default');
  });

  it('clearNamespaces', () => {
    const store = useNavigationStore();
    store.toggleNamespace('cluster-1', 'default');
    store.toggleNamespace('cluster-1', 'kube-system');
    store.clearNamespaces('cluster-1');
    expect(store.selectedNamespacesByCluster['cluster-1']).toEqual([]);
  });

  it('클러스터별 독립적으로 기억', () => {
    const store = useNavigationStore();
    store.toggleNamespace('cluster-1', 'default');
    store.toggleNamespace('cluster-2', 'monitoring');
    expect(store.selectedNamespacesByCluster['cluster-1']).toContain('default');
    expect(store.selectedNamespacesByCluster['cluster-2']).toContain('monitoring');
    expect(store.selectedNamespacesByCluster['cluster-1']).not.toContain('monitoring');
  });

  it('selectedNamespaces는 activeClusterId 기준', () => {
    const store = useNavigationStore();
    store.toggleNamespace('cluster-1', 'ns-a');
    store.toggleNamespace('cluster-2', 'ns-b');
    store.setActiveCluster('cluster-1');
    expect(store.selectedNamespaces).toContain('ns-a');
    expect(store.selectedNamespaces).not.toContain('ns-b');
  });

  it('paletteOpen toggle', () => {
    const store = useNavigationStore();
    expect(store.paletteOpen).toBe(false);
    store.openPalette();
    expect(store.paletteOpen).toBe(true);
    store.closePalette();
    expect(store.paletteOpen).toBe(false);
  });

  it('helpOpen toggle', () => {
    const store = useNavigationStore();
    store.toggleHelp();
    expect(store.helpOpen).toBe(true);
    store.toggleHelp();
    expect(store.helpOpen).toBe(false);
    store.toggleHelp();
    store.closeHelp();
    expect(store.helpOpen).toBe(false);
  });

  it('parsedSearch는 searchQuery에서 파생', () => {
    const store = useNavigationStore();
    store.setSearchQuery('nginx app=web');
    expect(store.parsedSearch.nameFilter).toBe('nginx');
    expect(store.parsedSearch.labelSelectors).toEqual({ app: 'web' });
  });
});

// ── useResourceFilter ────────────────────────────────────────────────────────

function makeRow(name: string, namespace: string, labels: Record<string, string> = {}): ResourceObject {
  return {
    uid: `${namespace}/${name}`,
    name,
    namespace,
    resourceVersion: '1',
    labels: Object.entries(labels).map(([key, value]) => ({ key, value })),
    rawJson: JSON.stringify({ metadata: { name, namespace, labels } }),
  };
}

describe('useResourceFilter', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const rows = [
    makeRow('nginx-1', 'default', { app: 'web' }),
    makeRow('nginx-2', 'default', { app: 'api' }),
    makeRow('redis-1', 'kube-system', { app: 'cache' }),
  ];

  it('네임스페이스 미선택 시 모두 반환', () => {
    const result = useResourceFilter(
      ref(rows),
      ref([]),
      ref({ nameFilter: '', labelSelectors: {} }),
    );
    expect(result.value).toHaveLength(3);
  });

  it('네임스페이스 필터', () => {
    const result = useResourceFilter(
      ref(rows),
      ref(['default']),
      ref({ nameFilter: '', labelSelectors: {} }),
    );
    expect(result.value).toHaveLength(2);
    expect(result.value.every((r) => r.namespace === 'default')).toBe(true);
  });

  it('이름 필터 (부분 일치)', () => {
    const result = useResourceFilter(
      ref(rows),
      ref([]),
      ref({ nameFilter: 'nginx', labelSelectors: {} }),
    );
    expect(result.value).toHaveLength(2);
  });

  it('레이블 필터', () => {
    const result = useResourceFilter(
      ref(rows),
      ref([]),
      ref({ nameFilter: '', labelSelectors: { app: 'web' } }),
    );
    expect(result.value).toHaveLength(1);
    expect(result.value[0].name).toBe('nginx-1');
  });

  it('네임스페이스 + 이름 복합 필터', () => {
    const result = useResourceFilter(
      ref(rows),
      ref(['default']),
      ref({ nameFilter: 'nginx', labelSelectors: {} }),
    );
    expect(result.value).toHaveLength(2);
  });

  it('네임스페이스 + 레이블 복합 필터', () => {
    const result = useResourceFilter(
      ref(rows),
      ref(['default']),
      ref({ nameFilter: '', labelSelectors: { app: 'web' } }),
    );
    expect(result.value).toHaveLength(1);
    expect(result.value[0].name).toBe('nginx-1');
  });

  it('일치 없으면 빈 배열', () => {
    const result = useResourceFilter(
      ref(rows),
      ref([]),
      ref({ nameFilter: 'nonexistent', labelSelectors: {} }),
    );
    expect(result.value).toHaveLength(0);
  });
});
