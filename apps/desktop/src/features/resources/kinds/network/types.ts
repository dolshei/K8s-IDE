export type NetworkKind = 'Service' | 'Ingress' | 'NetworkPolicy' | 'Endpoints';

export interface ServiceInfo {
  type: string;
  clusterIP: string;
  externalIP: string | null;
  ports: string[];
}

export interface IngressInfo {
  ingressClass: string | null;
  hosts: string[];
  tls: boolean;
}

export interface NetworkPolicyInfo {
  podSelector: string;
  policyTypes: string[];
  ingressRuleCount: number;
  egressRuleCount: number;
}

export interface EndpointsInfo {
  readyAddresses: number;
  notReadyAddresses: number;
}
