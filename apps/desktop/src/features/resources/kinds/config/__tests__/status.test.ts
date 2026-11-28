import { describe, it, expect } from 'vitest';
import {
  configMapStatus,
  secretStatus,
  secretRevealedValues,
  resourceQuotaStatus,
  limitRangeStatus,
  hpaStatus,
  pdbStatus,
} from '../status';

describe('configMapStatus', () => {
  it('extracts data and binaryData keys', () => {
    const raw = JSON.stringify({ data: { key1: 'v1', key2: 'v2' }, binaryData: { bin1: 'abc' } });
    const s = configMapStatus(raw);
    expect(s.dataKeys).toEqual(['key1', 'key2']);
    expect(s.binaryDataKeys).toEqual(['bin1']);
  });

  it('returns empty arrays when no data', () => {
    const s = configMapStatus(JSON.stringify({}));
    expect(s.dataKeys).toHaveLength(0);
    expect(s.binaryDataKeys).toHaveLength(0);
  });

  it('handles invalid JSON gracefully', () => {
    const s = configMapStatus('not-json');
    expect(s.dataKeys).toHaveLength(0);
  });
});

describe('secretStatus', () => {
  it('Secret 값이 secretStatus 반환값에 노출되지 않는다', () => {
    const password = btoa('secret123');
    const apiKey = btoa('topsecret');
    const raw = JSON.stringify({
      type: 'Opaque',
      data: { password, 'api-key': apiKey },
    });
    const s = secretStatus(raw);
    const serialized = JSON.stringify(s);
    expect(serialized).not.toContain(password);
    expect(serialized).not.toContain(apiKey);
    expect(serialized).not.toContain('secret123');
    expect(serialized).not.toContain('topsecret');
  });

  it('key 목록만 반환하고 value는 포함하지 않는다', () => {
    const raw = JSON.stringify({
      type: 'kubernetes.io/tls',
      data: { 'tls.crt': btoa('cert'), 'tls.key': btoa('privkey') },
    });
    const s = secretStatus(raw);
    expect(s.dataKeys).toContain('tls.crt');
    expect(s.dataKeys).toContain('tls.key');
    expect(s.type).toBe('kubernetes.io/tls');
    expect(Object.keys(s)).not.toContain('data');
    expect(Object.keys(s)).not.toContain('values');
  });

  it('type 기본값은 Opaque', () => {
    const s = secretStatus(JSON.stringify({ data: {} }));
    expect(s.type).toBe('Opaque');
  });

  it('빈 Secret 처리', () => {
    const s = secretStatus(JSON.stringify({}));
    expect(s.dataKeys).toHaveLength(0);
  });
});

describe('secretRevealedValues', () => {
  it('base64 디코딩된 값을 반환한다', () => {
    const raw = JSON.stringify({ data: { password: btoa('secret123') } });
    const vals = secretRevealedValues(raw);
    expect(vals['password']).toBe('secret123');
  });

  it('data 없으면 빈 객체 반환', () => {
    expect(secretRevealedValues(JSON.stringify({}))).toEqual({});
  });
});

describe('resourceQuotaStatus', () => {
  it('hard와 used 값을 추출한다', () => {
    const raw = JSON.stringify({
      status: { hard: { pods: '10', 'requests.cpu': '4' }, used: { pods: '3' } },
    });
    const s = resourceQuotaStatus(raw);
    expect(s.hard['pods']).toBe('10');
    expect(s.used['pods']).toBe('3');
  });

  it('status 없으면 빈 객체 반환', () => {
    const s = resourceQuotaStatus(JSON.stringify({}));
    expect(Object.keys(s.hard)).toHaveLength(0);
    expect(Object.keys(s.used)).toHaveLength(0);
  });
});

describe('limitRangeStatus', () => {
  it('Container 타입 limit 항목을 추출한다', () => {
    const raw = JSON.stringify({
      spec: {
        limits: [
          {
            type: 'Container',
            max: { cpu: '2', memory: '1Gi' },
            default: { cpu: '500m', memory: '256Mi' },
          },
        ],
      },
    });
    const s = limitRangeStatus(raw);
    expect(s.limits.length).toBeGreaterThan(0);
    const cpuLimit = s.limits.find((l) => l.resource === 'cpu');
    expect(cpuLimit?.max).toBe('2');
    expect(cpuLimit?.default).toBe('500m');
    expect(cpuLimit?.limitType).toBe('Container');
  });

  it('limits 없으면 빈 배열 반환', () => {
    const s = limitRangeStatus(JSON.stringify({}));
    expect(s.limits).toHaveLength(0);
  });
});

describe('hpaStatus', () => {
  it('replicas와 scaleTargetRef를 파싱한다', () => {
    const raw = JSON.stringify({
      spec: { minReplicas: 2, maxReplicas: 10, scaleTargetRef: { kind: 'Deployment', name: 'my-app' } },
      status: { currentReplicas: 3, desiredReplicas: 5 },
    });
    const s = hpaStatus(raw);
    expect(s.minReplicas).toBe(2);
    expect(s.maxReplicas).toBe(10);
    expect(s.currentReplicas).toBe(3);
    expect(s.scaleTargetRef).toBe('Deployment/my-app');
  });

  it('scaleTargetRef 없으면 "-" 반환', () => {
    const s = hpaStatus(JSON.stringify({}));
    expect(s.scaleTargetRef).toBe('-');
  });
});

describe('pdbStatus', () => {
  it('minAvailable과 disruptions 정보를 파싱한다', () => {
    const raw = JSON.stringify({
      spec: { minAvailable: 2 },
      status: { currentHealthy: 3, desiredHealthy: 2, disruptionsAllowed: 1 },
    });
    const s = pdbStatus(raw);
    expect(s.minAvailable).toBe('2');
    expect(s.maxUnavailable).toBeNull();
    expect(s.disruptionsAllowed).toBe(1);
  });

  it('maxUnavailable 사용 시 minAvailable은 null', () => {
    const raw = JSON.stringify({ spec: { maxUnavailable: 1 }, status: {} });
    const s = pdbStatus(raw);
    expect(s.maxUnavailable).toBe('1');
    expect(s.minAvailable).toBeNull();
  });
});
