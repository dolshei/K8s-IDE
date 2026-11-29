import { describe, it, expect } from 'vitest';
import { ADD_CLUSTER_QUERY, wantsAddCluster, withoutAddCluster } from '../addClusterQuery';

describe('addClusterQuery', () => {
  it('wantsAddCluster — 플래그가 있으면 true', () => {
    expect(wantsAddCluster({ [ADD_CLUSTER_QUERY]: '1' })).toBe(true);
  });

  it('wantsAddCluster — 플래그가 없으면 false', () => {
    expect(wantsAddCluster({})).toBe(false);
    expect(wantsAddCluster({ other: 'x' })).toBe(false);
  });

  it('withoutAddCluster — 플래그만 지우고 나머지 쿼리는 유지', () => {
    const query = { [ADD_CLUSTER_QUERY]: '1', ns: 'default' };
    expect(withoutAddCluster(query)).toEqual({ ns: 'default' });
    expect(query[ADD_CLUSTER_QUERY]).toBe('1');
  });
});
