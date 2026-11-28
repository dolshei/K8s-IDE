import type {
  ServiceAccountInfo,
  RoleInfo,
  ClusterRoleInfo,
  RoleBindingInfo,
  ClusterRoleBindingInfo,
  SubjectEntry,
} from './types';

export function serviceAccountStatus(rawJson: string): ServiceAccountInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      secrets?: unknown[];
    };
    return { secretCount: (obj.secrets ?? []).length };
  } catch {
    return { secretCount: 0 };
  }
}

export function roleStatus(rawJson: string): RoleInfo {
  try {
    const obj = JSON.parse(rawJson) as { rules?: unknown[] };
    return { ruleCount: (obj.rules ?? []).length };
  } catch {
    return { ruleCount: 0 };
  }
}

export function clusterRoleStatus(rawJson: string): ClusterRoleInfo {
  try {
    const obj = JSON.parse(rawJson) as { rules?: unknown[] };
    return { ruleCount: (obj.rules ?? []).length };
  } catch {
    return { ruleCount: 0 };
  }
}

function parseSubjects(raw: unknown[]): SubjectEntry[] {
  return raw.map((s) => {
    const sub = s as { kind?: string; name?: string; namespace?: string };
    return {
      kind: sub.kind ?? 'User',
      name: sub.name ?? '-',
      namespace: sub.namespace ?? null,
    };
  });
}

export function roleBindingStatus(rawJson: string): RoleBindingInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      roleRef?: { kind?: string; name?: string };
      subjects?: unknown[];
    };
    return {
      roleName: obj.roleRef?.name ?? '-',
      roleKind: obj.roleRef?.kind ?? 'Role',
      subjects: parseSubjects(obj.subjects ?? []),
    };
  } catch {
    return { roleName: '-', roleKind: 'Role', subjects: [] };
  }
}

export function clusterRoleBindingStatus(rawJson: string): ClusterRoleBindingInfo {
  try {
    const obj = JSON.parse(rawJson) as {
      roleRef?: { kind?: string; name?: string };
      subjects?: unknown[];
    };
    return {
      roleName: obj.roleRef?.name ?? '-',
      roleKind: obj.roleRef?.kind ?? 'ClusterRole',
      subjects: parseSubjects(obj.subjects ?? []),
    };
  } catch {
    return { roleName: '-', roleKind: 'ClusterRole', subjects: [] };
  }
}
