import { describe, expect, it } from 'vitest';
import { CATEGORY_KINDS, RESOURCE_CATEGORIES, kindsForCategory } from '../categories';

const kinds = [
  { kind: 'Service' },
  { kind: 'Node' },
  { kind: 'Secret' },
  { kind: 'Deployment' },
  { kind: 'Pod' },
  { kind: 'ConfigMap' },
  { kind: 'PersistentVolumeClaim' },
];

describe('kindsForCategory', () => {
  it('returns all kinds unchanged when no category is given', () => {
    expect(kindsForCategory(kinds, undefined)).toEqual(kinds);
  });

  it('keeps only workload kinds, in category order', () => {
    expect(kindsForCategory(kinds, 'workloads').map((k) => k.kind)).toEqual(['Pod', 'Deployment']);
  });

  it('keeps only network kinds', () => {
    expect(kindsForCategory(kinds, 'network').map((k) => k.kind)).toEqual(['Service']);
  });

  it('keeps only storage kinds', () => {
    expect(kindsForCategory(kinds, 'storage').map((k) => k.kind)).toEqual([
      'PersistentVolumeClaim',
    ]);
  });

  it('keeps config kinds in category order', () => {
    expect(kindsForCategory(kinds, 'config').map((k) => k.kind)).toEqual(['ConfigMap', 'Secret']);
  });

  it('includes access-control kinds in the config category', () => {
    const rbac = [{ kind: 'RoleBinding' }, { kind: 'ServiceAccount' }];
    expect(kindsForCategory(rbac, 'config').map((k) => k.kind)).toEqual([
      'ServiceAccount',
      'RoleBinding',
    ]);
  });

  it('returns an empty list when no kind matches', () => {
    expect(kindsForCategory([{ kind: 'Node' }], 'workloads')).toEqual([]);
  });

  it('does not mutate the input', () => {
    const input = [{ kind: 'Deployment' }, { kind: 'Pod' }];
    kindsForCategory(input, 'workloads');
    expect(input.map((k) => k.kind)).toEqual(['Deployment', 'Pod']);
  });
});

describe('CATEGORY_KINDS', () => {
  it('assigns each kind to at most one category', () => {
    const all = RESOURCE_CATEGORIES.flatMap((c) => CATEGORY_KINDS[c]);
    expect(new Set(all).size).toBe(all.length);
  });
});
