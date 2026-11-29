import type { LocationQuery } from 'vue-router';

/** Query key that asks the Clusters screen to open the kubeconfig import form. */
export const ADD_CLUSTER_QUERY = 'addCluster';

/** True when the route query asks for the import form to be opened. */
export function wantsAddCluster(query: LocationQuery): boolean {
  const value = query[ADD_CLUSTER_QUERY];
  return value !== undefined && value !== null;
}

/** Returns the query without the add-cluster flag, for a router.replace. */
export function withoutAddCluster(query: LocationQuery): LocationQuery {
  const rest: LocationQuery = { ...query };
  delete rest[ADD_CLUSTER_QUERY];
  return rest;
}
