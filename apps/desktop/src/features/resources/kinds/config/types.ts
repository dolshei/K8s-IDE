export type ConfigKind =
  | 'ConfigMap'
  | 'Secret'
  | 'ResourceQuota'
  | 'LimitRange'
  | 'HorizontalPodAutoscaler'
  | 'PodDisruptionBudget';

export interface ConfigMapInfo {
  dataKeys: string[];
  binaryDataKeys: string[];
}

export interface SecretInfo {
  type: string;
  dataKeys: string[];
  // Values are intentionally NOT included to prevent accidental exposure
}

export interface ResourceQuotaInfo {
  hard: Record<string, string>;
  used: Record<string, string>;
}

export interface LimitEntry {
  limitType: string;
  resource: string;
  max: string | null;
  min: string | null;
  default: string | null;
  defaultRequest: string | null;
}

export interface LimitRangeInfo {
  limits: LimitEntry[];
}

export interface HPAInfo {
  minReplicas: number;
  maxReplicas: number;
  currentReplicas: number;
  desiredReplicas: number;
  scaleTargetRef: string;
}

export interface PDBInfo {
  minAvailable: string | null;
  maxUnavailable: string | null;
  currentHealthy: number;
  desiredHealthy: number;
  disruptionsAllowed: number;
}
