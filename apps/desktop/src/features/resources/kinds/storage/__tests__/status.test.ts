import { describe, it, expect } from 'vitest';
import { pvStatus, pvcStatus, storageClassStatus } from '../status';

describe('pvStatus', () => {
  it('capacity, accessModes, reclaimPolicy, status 파싱', () => {
    const raw = JSON.stringify({
      spec: {
        capacity: { storage: '10Gi' },
        accessModes: ['ReadWriteOnce'],
        persistentVolumeReclaimPolicy: 'Delete',
        storageClassName: 'standard',
        claimRef: { namespace: 'default', name: 'my-pvc' },
      },
      status: { phase: 'Bound' },
    });
    const s = pvStatus(raw);
    expect(s.capacity).toBe('10Gi');
    expect(s.accessModes).toEqual(['ReadWriteOnce']);
    expect(s.reclaimPolicy).toBe('Delete');
    expect(s.status).toBe('Bound');
    expect(s.storageClass).toBe('standard');
    expect(s.claimRef).toBe('default/my-pvc');
  });

  it('claimRef 없으면 null', () => {
    const raw = JSON.stringify({ spec: {}, status: {} });
    const s = pvStatus(raw);
    expect(s.claimRef).toBeNull();
  });

  it('기본값 처리', () => {
    const s = pvStatus(JSON.stringify({}));
    expect(s.capacity).toBe('-');
    expect(s.reclaimPolicy).toBe('Retain');
    expect(s.status).toBe('Unknown');
  });
});

describe('pvcStatus', () => {
  it('status.phase와 capacity 파싱', () => {
    const raw = JSON.stringify({
      spec: {
        volumeName: 'pv-001',
        storageClassName: 'standard',
        accessModes: ['ReadWriteOnce'],
        resources: { requests: { storage: '5Gi' } },
      },
      status: { phase: 'Bound', capacity: { storage: '5Gi' }, accessModes: ['ReadWriteOnce'] },
    });
    const s = pvcStatus(raw);
    expect(s.status).toBe('Bound');
    expect(s.volumeName).toBe('pv-001');
    expect(s.capacity).toBe('5Gi');
    expect(s.accessModes).toEqual(['ReadWriteOnce']);
  });

  it('status.capacity 없으면 spec.resources.requests.storage 사용', () => {
    const raw = JSON.stringify({
      spec: { resources: { requests: { storage: '2Gi' } } },
      status: {},
    });
    const s = pvcStatus(raw);
    expect(s.capacity).toBe('2Gi');
  });

  it('volumeName 없으면 null', () => {
    const s = pvcStatus(JSON.stringify({ spec: {} }));
    expect(s.volumeName).toBeNull();
  });
});

describe('storageClassStatus', () => {
  it('provisioner와 기본값 파싱', () => {
    const raw = JSON.stringify({
      provisioner: 'kubernetes.io/aws-ebs',
      reclaimPolicy: 'Retain',
      volumeBindingMode: 'WaitForFirstConsumer',
      allowVolumeExpansion: true,
    });
    const s = storageClassStatus(raw);
    expect(s.provisioner).toBe('kubernetes.io/aws-ebs');
    expect(s.reclaimPolicy).toBe('Retain');
    expect(s.volumeBindingMode).toBe('WaitForFirstConsumer');
    expect(s.allowVolumeExpansion).toBe(true);
    expect(s.isDefault).toBe(false);
  });

  it('stable annotation으로 기본 StorageClass 감지', () => {
    const raw = JSON.stringify({
      provisioner: 'rancher.io/local-path',
      metadata: { annotations: { 'storageclass.kubernetes.io/is-default-class': 'true' } },
    });
    const s = storageClassStatus(raw);
    expect(s.isDefault).toBe(true);
  });

  it('beta annotation으로도 기본 StorageClass 감지', () => {
    const raw = JSON.stringify({
      provisioner: 'docker.io/hostpath',
      metadata: { annotations: { 'storageclass.beta.kubernetes.io/is-default-class': 'true' } },
    });
    const s = storageClassStatus(raw);
    expect(s.isDefault).toBe(true);
  });

  it('annotation 없으면 isDefault=false', () => {
    const raw = JSON.stringify({ provisioner: 'custom' });
    const s = storageClassStatus(raw);
    expect(s.isDefault).toBe(false);
  });
});
