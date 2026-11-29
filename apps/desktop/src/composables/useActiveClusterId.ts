import { computed, type ComputedRef } from 'vue';
import { useClusterStore } from '../stores/cluster';

/**
 * Id of the connected active cluster for screens behind `ClusterGate`.
 * The gate only renders those screens while a cluster is connected and
 * remounts them when the active cluster changes, so this is never empty
 * while they are mounted.
 */
export function useActiveClusterId(): ComputedRef<string> {
  const store = useClusterStore();
  return computed(() => store.connectedActiveId ?? '');
}
