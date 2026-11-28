import { describe, it, expect } from 'vitest';
import { namespaceStatus, nodeStatus } from '../status';

describe('namespaceStatus', () => {
  it('Active phase 반환', () => {
    const raw = JSON.stringify({ status: { phase: 'Active' } });
    expect(namespaceStatus(raw).phase).toBe('Active');
  });

  it('Terminating phase 반환', () => {
    const raw = JSON.stringify({ status: { phase: 'Terminating' } });
    expect(namespaceStatus(raw).phase).toBe('Terminating');
  });

  it('status 없으면 Active 기본값', () => {
    expect(namespaceStatus(JSON.stringify({})).phase).toBe('Active');
  });
});

describe('nodeStatus', () => {
  const makeNode = (overrides = {}) =>
    JSON.stringify({
      metadata: {
        labels: {
          'node-role.kubernetes.io/control-plane': '',
          'node-role.kubernetes.io/master': '',
        },
      },
      spec: { unschedulable: false },
      status: {
        conditions: [{ type: 'Ready', status: 'True', reason: 'KubeletReady' }],
        nodeInfo: { kubeletVersion: 'v1.28.0', osImage: 'Ubuntu 22.04' },
        allocatable: { cpu: '4', memory: '8Gi' },
      },
      ...overrides,
    });

  it('Ready 상태 파싱', () => {
    const s = nodeStatus(makeNode());
    expect(s.ready).toBe(true);
  });

  it('node-role labels에서 roles 추출', () => {
    const s = nodeStatus(makeNode());
    expect(s.roles).toContain('control-plane');
    expect(s.roles).toContain('master');
  });

  it('role labels 없으면 worker 기본값', () => {
    const raw = JSON.stringify({ status: { conditions: [] } });
    const s = nodeStatus(raw);
    expect(s.roles).toEqual(['worker']);
  });

  it('Ready=False이면 ready=false', () => {
    const raw = JSON.stringify({
      status: { conditions: [{ type: 'Ready', status: 'False' }] },
    });
    const s = nodeStatus(raw);
    expect(s.ready).toBe(false);
  });

  it('kubeletVersion, osImage 파싱', () => {
    const s = nodeStatus(makeNode());
    expect(s.kubeletVersion).toBe('v1.28.0');
    expect(s.osImage).toBe('Ubuntu 22.04');
  });

  it('allocatable CPU/Memory 파싱', () => {
    const s = nodeStatus(makeNode());
    expect(s.allocatableCpu).toBe('4');
    expect(s.allocatableMemory).toBe('8Gi');
  });

  it('allocatable 없으면 null 반환', () => {
    const raw = JSON.stringify({ status: { conditions: [] } });
    const s = nodeStatus(raw);
    expect(s.allocatableCpu).toBeNull();
    expect(s.allocatableMemory).toBeNull();
  });

  it('conditions 배열 파싱', () => {
    const s = nodeStatus(makeNode());
    expect(s.conditions).toHaveLength(1);
    expect(s.conditions[0]).toEqual({ type: 'Ready', status: 'True', reason: 'KubeletReady' });
  });

  it('unschedulable 기본값 false', () => {
    const s = nodeStatus(JSON.stringify({}));
    expect(s.unschedulable).toBe(false);
  });
});
