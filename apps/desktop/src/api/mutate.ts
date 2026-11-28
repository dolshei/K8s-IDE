import { commands } from '@kide/bindings';

export type {
  MutationError,
  FieldError,
  DiffEntry,
  DiffResult,
  PropagationPolicy,
} from '@kide/bindings';

import type {
  DiffResult as DiffResultType,
  PropagationPolicy as PropagationPolicyType,
  ResourceRef as ResourceRefType,
} from '@kide/bindings';

/** Dry-run a Server-Side Apply and return a normalised diff. */
export function previewApply(
  resourceRef: ResourceRefType,
  yaml: string,
): Promise<DiffResultType> {
  return commands.previewApply(resourceRef, yaml);
}

/** Apply a resource via Server-Side Apply. `force` takes ownership of conflicting fields. */
export function applyResource(
  resourceRef: ResourceRefType,
  yaml: string,
  force: boolean,
): Promise<void> {
  return commands.applyResource(resourceRef, yaml, force).then(() => {});
}

/** Delete one or more resources. */
export function deleteResources(
  refs: ResourceRefType[],
  propagation: PropagationPolicyType,
): Promise<void> {
  return commands.deleteResources(refs, propagation).then(() => {});
}

/** Scale a workload to `replicas`. */
export function scaleResource(
  resourceRef: ResourceRefType,
  replicas: number,
): Promise<void> {
  return commands.scaleResource(resourceRef, replicas).then(() => {});
}

/** Trigger a rollout restart by patching the restartedAt annotation. */
export function restartResource(resourceRef: ResourceRefType): Promise<void> {
  return commands.restartResource(resourceRef).then(() => {});
}

/** Mark a node as unschedulable (cordon). */
export function cordonNode(resourceRef: ResourceRefType): Promise<void> {
  return commands.cordonNode(resourceRef).then(() => {});
}

/** Mark a node as schedulable again (uncordon). */
export function uncordonNode(resourceRef: ResourceRefType): Promise<void> {
  return commands.uncordonNode(resourceRef).then(() => {});
}
