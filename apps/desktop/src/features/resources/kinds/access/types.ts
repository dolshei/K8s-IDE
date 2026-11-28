export type AccessKind =
  | 'ServiceAccount'
  | 'Role'
  | 'ClusterRole'
  | 'RoleBinding'
  | 'ClusterRoleBinding';

export interface ServiceAccountInfo {
  secretCount: number;
}

export interface RoleInfo {
  ruleCount: number;
}

export interface ClusterRoleInfo {
  ruleCount: number;
}

export interface SubjectEntry {
  kind: string;
  name: string;
  namespace: string | null;
}

export interface RoleBindingInfo {
  roleName: string;
  roleKind: string;
  subjects: SubjectEntry[];
}

export interface ClusterRoleBindingInfo {
  roleName: string;
  roleKind: string;
  subjects: SubjectEntry[];
}
