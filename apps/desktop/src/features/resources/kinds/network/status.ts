import type { ServiceInfo, IngressInfo, NetworkPolicyInfo, EndpointsInfo } from './types';

export function serviceStatus(rawJson: string): ServiceInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      spec?: {
        type?: string;
        clusterIP?: string;
        externalIPs?: string[];
        ports?: Array<{ port?: number; targetPort?: number | string; protocol?: string; name?: string }>;
      };
      status?: {
        loadBalancer?: { ingress?: Array<{ ip?: string; hostname?: string }> };
      };
    };
    const spec = obj.spec ?? {};
    const ports = (spec.ports ?? []).map((p) => {
      const proto = p.protocol ?? 'TCP';
      return p.name ? `${p.name}:${p.port}/${proto}` : `${p.port}/${proto}`;
    });
    const lbIngress = obj.status?.loadBalancer?.ingress;
    const externalIP =
      (spec.externalIPs ?? [])[0] ??
      lbIngress?.[0]?.ip ??
      lbIngress?.[0]?.hostname ??
      null;
    return {
      type: spec.type ?? 'ClusterIP',
      clusterIP: spec.clusterIP ?? 'None',
      externalIP,
      ports,
    };
  } catch {
    return { type: 'ClusterIP', clusterIP: 'None', externalIP: null, ports: [] };
  }
}

export function ingressStatus(rawJson: string): IngressInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      metadata?: { annotations?: Record<string, string> };
      spec?: {
        ingressClassName?: string;
        rules?: Array<{ host?: string }>;
        tls?: unknown[];
      };
    };
    const spec = obj.spec ?? {};
    const ingressClass =
      spec.ingressClassName ??
      obj.metadata?.annotations?.['kubernetes.io/ingress.class'] ??
      null;
    const hosts = (spec.rules ?? [])
      .map((r) => r.host ?? '*')
      .filter(Boolean);
    return {
      ingressClass,
      hosts,
      tls: (spec.tls ?? []).length > 0,
    };
  } catch {
    return { ingressClass: null, hosts: [], tls: false };
  }
}

export function networkPolicyStatus(rawJson: string): NetworkPolicyInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      spec?: {
        podSelector?: { matchLabels?: Record<string, string> };
        policyTypes?: string[];
        ingress?: unknown[];
        egress?: unknown[];
      };
    };
    const spec = obj.spec ?? {};
    const labels = spec.podSelector?.matchLabels ?? {};
    const selectorStr =
      Object.keys(labels).length === 0
        ? '<all>'
        : Object.entries(labels)
            .map(([k, v]) => `${k}=${v}`)
            .join(',');
    return {
      podSelector: selectorStr,
      policyTypes: spec.policyTypes ?? [],
      ingressRuleCount: (spec.ingress ?? []).length,
      egressRuleCount: (spec.egress ?? []).length,
    };
  } catch {
    return { podSelector: '<all>', policyTypes: [], ingressRuleCount: 0, egressRuleCount: 0 };
  }
}

export function endpointsStatus(rawJson: string): EndpointsInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      subsets?: Array<{
        addresses?: unknown[];
        notReadyAddresses?: unknown[];
      }>;
    };
    let ready = 0;
    let notReady = 0;
    for (const subset of obj.subsets ?? []) {
      ready += (subset.addresses ?? []).length;
      notReady += (subset.notReadyAddresses ?? []).length;
    }
    return { readyAddresses: ready, notReadyAddresses: notReady };
  } catch {
    return { readyAddresses: 0, notReadyAddresses: 0 };
  }
}
