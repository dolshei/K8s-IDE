import type { ResourceRef } from '@kide/bindings';
import type { DiffResult, PropagationPolicy } from '../mutate';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function previewApply(resourceRef: ResourceRef, _yaml: string): Promise<DiffResult> {
  return Promise.resolve({
    resourceRef,
    entries: [
      {
        path: '.spec.replicas',
        before: '1',
        after: '3',
      },
    ],
    hasConflict: false,
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function applyResource(_resourceRef: ResourceRef, _yaml: string, _force: boolean): Promise<void> {
  return Promise.resolve();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function deleteResources(_refs: ResourceRef[], _propagation: PropagationPolicy): Promise<void> {
  return Promise.resolve();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function scaleResource(_resourceRef: ResourceRef, _replicas: number): Promise<void> {
  return Promise.resolve();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function restartResource(_resourceRef: ResourceRef): Promise<void> {
  return Promise.resolve();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function cordonNode(_resourceRef: ResourceRef): Promise<void> {
  return Promise.resolve();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function uncordonNode(_resourceRef: ResourceRef): Promise<void> {
  return Promise.resolve();
}
