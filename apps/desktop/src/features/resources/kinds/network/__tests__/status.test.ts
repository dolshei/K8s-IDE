import { describe, it, expect } from 'vitest';
import { serviceStatus, ingressStatus, networkPolicyStatus, endpointsStatus } from '../status';

describe('serviceStatus', () => {
  it('ClusterIP Service 기본값 파싱', () => {
    const raw = JSON.stringify({
      spec: { type: 'ClusterIP', clusterIP: '10.96.0.1', ports: [{ port: 80, protocol: 'TCP' }] },
    });
    const s = serviceStatus(raw);
    expect(s.type).toBe('ClusterIP');
    expect(s.clusterIP).toBe('10.96.0.1');
    expect(s.externalIP).toBeNull();
    expect(s.ports).toContain('80/TCP');
  });

  it('LoadBalancer externalIP 추출', () => {
    const raw = JSON.stringify({
      spec: { type: 'LoadBalancer', clusterIP: '10.96.0.2' },
      status: { loadBalancer: { ingress: [{ ip: '1.2.3.4' }] } },
    });
    const s = serviceStatus(raw);
    expect(s.externalIP).toBe('1.2.3.4');
  });

  it('externalIPs 필드 우선순위', () => {
    const raw = JSON.stringify({
      spec: { type: 'NodePort', clusterIP: '10.96.0.3', externalIPs: ['5.6.7.8'] },
    });
    const s = serviceStatus(raw);
    expect(s.externalIP).toBe('5.6.7.8');
  });

  it('named port 형식', () => {
    const raw = JSON.stringify({
      spec: { ports: [{ name: 'http', port: 8080, protocol: 'TCP' }] },
    });
    const s = serviceStatus(raw);
    expect(s.ports).toContain('http:8080/TCP');
  });

  it('빈 spec 처리', () => {
    const s = serviceStatus(JSON.stringify({}));
    expect(s.type).toBe('ClusterIP');
    expect(s.clusterIP).toBe('None');
  });
});

describe('ingressStatus', () => {
  it('ingressClassName과 hosts 추출', () => {
    const raw = JSON.stringify({
      spec: {
        ingressClassName: 'nginx',
        rules: [{ host: 'app.example.com' }, { host: 'api.example.com' }],
        tls: [{}],
      },
    });
    const s = ingressStatus(raw);
    expect(s.ingressClass).toBe('nginx');
    expect(s.hosts).toEqual(['app.example.com', 'api.example.com']);
    expect(s.tls).toBe(true);
  });

  it('annotation에서 ingressClass 추출', () => {
    const raw = JSON.stringify({
      metadata: { annotations: { 'kubernetes.io/ingress.class': 'traefik' } },
      spec: { rules: [] },
    });
    const s = ingressStatus(raw);
    expect(s.ingressClass).toBe('traefik');
  });

  it('tls 없으면 false', () => {
    const s = ingressStatus(JSON.stringify({ spec: {} }));
    expect(s.tls).toBe(false);
  });
});

describe('networkPolicyStatus', () => {
  it('podSelector labels 직렬화', () => {
    const raw = JSON.stringify({
      spec: {
        podSelector: { matchLabels: { app: 'web', env: 'prod' } },
        policyTypes: ['Ingress', 'Egress'],
        ingress: [{}, {}],
        egress: [{}],
      },
    });
    const s = networkPolicyStatus(raw);
    expect(s.podSelector).toContain('app=web');
    expect(s.policyTypes).toEqual(['Ingress', 'Egress']);
    expect(s.ingressRuleCount).toBe(2);
    expect(s.egressRuleCount).toBe(1);
  });

  it('빈 podSelector는 <all> 표시', () => {
    const raw = JSON.stringify({ spec: { podSelector: {} } });
    const s = networkPolicyStatus(raw);
    expect(s.podSelector).toBe('<all>');
  });
});

describe('endpointsStatus', () => {
  it('ready와 notReady 주소 수 집계', () => {
    const raw = JSON.stringify({
      subsets: [
        { addresses: [{}, {}], notReadyAddresses: [{}] },
        { addresses: [{}] },
      ],
    });
    const s = endpointsStatus(raw);
    expect(s.readyAddresses).toBe(3);
    expect(s.notReadyAddresses).toBe(1);
  });

  it('subsets 없으면 0 반환', () => {
    const s = endpointsStatus(JSON.stringify({}));
    expect(s.readyAddresses).toBe(0);
    expect(s.notReadyAddresses).toBe(0);
  });
});
