import { describe, it, expect } from 'vitest';
import {
  serviceAccountStatus,
  roleStatus,
  clusterRoleStatus,
  roleBindingStatus,
  clusterRoleBindingStatus,
} from '../status';

describe('serviceAccountStatus', () => {
  it('secrets 배열 길이 반환', () => {
    const raw = JSON.stringify({ secrets: [{}, {}, {}] });
    expect(serviceAccountStatus(raw).secretCount).toBe(3);
  });

  it('secrets 없으면 0', () => {
    expect(serviceAccountStatus(JSON.stringify({})).secretCount).toBe(0);
  });
});

describe('roleStatus', () => {
  it('rules 개수 반환', () => {
    const raw = JSON.stringify({ rules: [{}, {}, {}, {}] });
    expect(roleStatus(raw).ruleCount).toBe(4);
  });

  it('rules 없으면 0', () => {
    expect(roleStatus(JSON.stringify({})).ruleCount).toBe(0);
  });
});

describe('clusterRoleStatus', () => {
  it('rules 개수 반환', () => {
    const raw = JSON.stringify({ rules: [{}, {}] });
    expect(clusterRoleStatus(raw).ruleCount).toBe(2);
  });

  it('rules 없으면 0', () => {
    expect(clusterRoleStatus(JSON.stringify({})).ruleCount).toBe(0);
  });
});

describe('roleBindingStatus', () => {
  it('roleRef와 subjects 파싱', () => {
    const raw = JSON.stringify({
      roleRef: { kind: 'Role', name: 'pod-reader' },
      subjects: [
        { kind: 'ServiceAccount', name: 'default', namespace: 'default' },
        { kind: 'User', name: 'alice' },
      ],
    });
    const s = roleBindingStatus(raw);
    expect(s.roleName).toBe('pod-reader');
    expect(s.roleKind).toBe('Role');
    expect(s.subjects).toHaveLength(2);
    expect(s.subjects[0]).toEqual({ kind: 'ServiceAccount', name: 'default', namespace: 'default' });
    expect(s.subjects[1]).toEqual({ kind: 'User', name: 'alice', namespace: null });
  });

  it('roleRef 없으면 기본값 반환', () => {
    const s = roleBindingStatus(JSON.stringify({}));
    expect(s.roleName).toBe('-');
    expect(s.roleKind).toBe('Role');
    expect(s.subjects).toHaveLength(0);
  });
});

describe('clusterRoleBindingStatus', () => {
  it('ClusterRole roleRef 파싱', () => {
    const raw = JSON.stringify({
      roleRef: { kind: 'ClusterRole', name: 'cluster-admin' },
      subjects: [{ kind: 'Group', name: 'system:masters' }],
    });
    const s = clusterRoleBindingStatus(raw);
    expect(s.roleName).toBe('cluster-admin');
    expect(s.roleKind).toBe('ClusterRole');
    expect(s.subjects[0].kind).toBe('Group');
  });

  it('빈 subjects는 빈 배열', () => {
    const raw = JSON.stringify({ roleRef: { kind: 'ClusterRole', name: 'view' } });
    const s = clusterRoleBindingStatus(raw);
    expect(s.subjects).toHaveLength(0);
  });
});
