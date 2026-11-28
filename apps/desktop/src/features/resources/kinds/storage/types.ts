export type StorageKind = 'PersistentVolume' | 'PersistentVolumeClaim' | 'StorageClass';

export interface PVInfo {
  capacity: string;
  accessModes: string[];
  reclaimPolicy: string;
  status: string;
  storageClass: string;
  claimRef: string | null;
}

export interface PVCInfo {
  status: string;
  volumeName: string | null;
  capacity: string;
  accessModes: string[];
  storageClass: string;
}

export interface StorageClassInfo {
  provisioner: string;
  reclaimPolicy: string;
  volumeBindingMode: string;
  isDefault: boolean;
  allowVolumeExpansion: boolean;
}
