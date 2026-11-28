import type { PVInfo, PVCInfo, StorageClassInfo } from './types';

export function pvStatus(rawJson: string): PVInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      metadata?: { annotations?: Record<string, string> };
      spec?: {
        capacity?: { storage?: string };
        accessModes?: string[];
        persistentVolumeReclaimPolicy?: string;
        storageClassName?: string;
        claimRef?: { namespace?: string; name?: string };
      };
      status?: { phase?: string };
    };
    const spec = obj.spec ?? {};
    const claimRef = spec.claimRef
      ? `${spec.claimRef.namespace ?? ''}/${spec.claimRef.name ?? ''}`
      : null;
    return {
      capacity: spec.capacity?.storage ?? '-',
      accessModes: spec.accessModes ?? [],
      reclaimPolicy: spec.persistentVolumeReclaimPolicy ?? 'Retain',
      status: obj.status?.phase ?? 'Unknown',
      storageClass: spec.storageClassName ?? '-',
      claimRef,
    };
  } catch {
    return {
      capacity: '-',
      accessModes: [],
      reclaimPolicy: 'Retain',
      status: 'Unknown',
      storageClass: '-',
      claimRef: null,
    };
  }
}

export function pvcStatus(rawJson: string): PVCInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      spec?: {
        volumeName?: string;
        storageClassName?: string;
        accessModes?: string[];
        resources?: { requests?: { storage?: string } };
      };
      status?: {
        phase?: string;
        capacity?: { storage?: string };
        accessModes?: string[];
      };
    };
    const spec = obj.spec ?? {};
    const status = obj.status ?? {};
    return {
      status: status.phase ?? 'Unknown',
      volumeName: spec.volumeName ?? null,
      capacity:
        status.capacity?.storage ?? spec.resources?.requests?.storage ?? '-',
      accessModes: status.accessModes ?? spec.accessModes ?? [],
      storageClass: spec.storageClassName ?? '-',
    };
  } catch {
    return {
      status: 'Unknown',
      volumeName: null,
      capacity: '-',
      accessModes: [],
      storageClass: '-',
    };
  }
}

export function storageClassStatus(rawJson: string): StorageClassInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      metadata?: { annotations?: Record<string, string> };
      provisioner?: string;
      reclaimPolicy?: string;
      volumeBindingMode?: string;
      allowVolumeExpansion?: boolean;
    };
    const annotations = obj.metadata?.annotations ?? {};
    const isDefault =
      annotations['storageclass.kubernetes.io/is-default-class'] === 'true' ||
      annotations['storageclass.beta.kubernetes.io/is-default-class'] === 'true';
    return {
      provisioner: obj.provisioner ?? '-',
      reclaimPolicy: obj.reclaimPolicy ?? 'Delete',
      volumeBindingMode: obj.volumeBindingMode ?? 'Immediate',
      isDefault,
      allowVolumeExpansion: obj.allowVolumeExpansion ?? false,
    };
  } catch {
    return {
      provisioner: '-',
      reclaimPolicy: 'Delete',
      volumeBindingMode: 'Immediate',
      isDefault: false,
      allowVolumeExpansion: false,
    };
  }
}
