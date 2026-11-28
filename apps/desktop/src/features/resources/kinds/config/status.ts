import type {
  ConfigMapInfo,
  SecretInfo,
  ResourceQuotaInfo,
  LimitRangeInfo,
  LimitEntry,
  HPAInfo,
  PDBInfo,
} from './types';

export function configMapStatus(rawJson: string): ConfigMapInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      data?: Record<string, string> | null;
      binaryData?: Record<string, string> | null;
    };
    return {
      dataKeys: Object.keys(obj.data ?? {}),
      binaryDataKeys: Object.keys(obj.binaryData ?? {}),
    };
  } catch {
    return { dataKeys: [], binaryDataKeys: [] };
  }
}

export function secretStatus(rawJson: string): SecretInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      type?: string;
      data?: Record<string, unknown> | null;
    };
    return {
      type: obj.type ?? 'Opaque',
      dataKeys: Object.keys(obj.data ?? {}),
      // Values are intentionally NOT returned to prevent accidental exposure
    };
  } catch {
    return { type: 'Opaque', dataKeys: [] };
  }
}

// Called only on explicit user action (reveal button click).
// Never call this in a computed that feeds a template by default.
export function secretRevealedValues(rawJson: string): Record<string, string> {
  try {
    const obj = JSON.parse(rawJson) as {
      data?: Record<string, string> | null;
    };
    if (!obj.data) return {};
    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.data)) {
      try {
        result[k] = atob(v);
      } catch {
        result[k] = v;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function resourceQuotaStatus(rawJson: string): ResourceQuotaInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      status?: {
        hard?: Record<string, string>;
        used?: Record<string, string>;
      };
    };
    return {
      hard: obj.status?.hard ?? {},
      used: obj.status?.used ?? {},
    };
  } catch {
    return { hard: {}, used: {} };
  }
}

export function limitRangeStatus(rawJson: string): LimitRangeInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      spec?: {
        limits?: Array<{
          type: string;
          max?: Record<string, string>;
          min?: Record<string, string>;
          default?: Record<string, string>;
          defaultRequest?: Record<string, string>;
        }>;
      };
    };
    const limits: LimitEntry[] = [];
    for (const limit of obj.spec?.limits ?? []) {
      const resources = new Set([
        ...Object.keys(limit.max ?? {}),
        ...Object.keys(limit.min ?? {}),
        ...Object.keys(limit.default ?? {}),
        ...Object.keys(limit.defaultRequest ?? {}),
      ]);
      for (const resource of resources) {
        limits.push({
          limitType: limit.type,
          resource,
          max: limit.max?.[resource] ?? null,
          min: limit.min?.[resource] ?? null,
          default: limit.default?.[resource] ?? null,
          defaultRequest: limit.defaultRequest?.[resource] ?? null,
        });
      }
    }
    return { limits };
  } catch {
    return { limits: [] };
  }
}

export function hpaStatus(rawJson: string): HPAInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      spec?: {
        minReplicas?: number;
        maxReplicas?: number;
        scaleTargetRef?: { kind: string; name: string };
      };
      status?: {
        currentReplicas?: number;
        desiredReplicas?: number;
      };
    };
    const ref = obj.spec?.scaleTargetRef;
    return {
      minReplicas: obj.spec?.minReplicas ?? 1,
      maxReplicas: obj.spec?.maxReplicas ?? 1,
      currentReplicas: obj.status?.currentReplicas ?? 0,
      desiredReplicas: obj.status?.desiredReplicas ?? 0,
      scaleTargetRef: ref ? `${ref.kind}/${ref.name}` : '-',
    };
  } catch {
    return {
      minReplicas: 0,
      maxReplicas: 0,
      currentReplicas: 0,
      desiredReplicas: 0,
      scaleTargetRef: '-',
    };
  }
}

export function pdbStatus(rawJson: string): PDBInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      spec?: {
        minAvailable?: string | number;
        maxUnavailable?: string | number;
      };
      status?: {
        currentHealthy?: number;
        desiredHealthy?: number;
        disruptionsAllowed?: number;
      };
    };
    return {
      minAvailable:
        obj.spec?.minAvailable != null ? String(obj.spec.minAvailable) : null,
      maxUnavailable:
        obj.spec?.maxUnavailable != null ? String(obj.spec.maxUnavailable) : null,
      currentHealthy: obj.status?.currentHealthy ?? 0,
      desiredHealthy: obj.status?.desiredHealthy ?? 0,
      disruptionsAllowed: obj.status?.disruptionsAllowed ?? 0,
    };
  } catch {
    return {
      minAvailable: null,
      maxUnavailable: null,
      currentHealthy: 0,
      desiredHealthy: 0,
      disruptionsAllowed: 0,
    };
  }
}
