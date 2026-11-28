/**
 * Orchestrates the preview → confirm → apply flow for a single resource.
 *
 * Usage:
 *   const { preview, confirm, cancel, dialogVisible, entries, ... } = useApplyFlow();
 *   await preview(resourceRef, yaml);   // runs dry-run, opens confirmation dialog
 *   // ConfirmApplyDialog emits confirm(force) → call confirm(force)
 */
import { ref, type Ref } from 'vue';
import type { ResourceRef } from '@kide/bindings';
import type { DiffEntry, MutationError } from '../../api/mutate';
import { previewApply, applyResource } from '../../api/mutate';

export interface UseApplyFlowReturn {
  previewing: Ref<boolean>;
  applying: Ref<boolean>;
  dialogVisible: Ref<boolean>;
  entries: Ref<DiffEntry[]>;
  hasConflict: Ref<boolean>;
  error: Ref<string | null>;
  succeeded: Ref<boolean>;
  preview: (resourceRef: ResourceRef, yaml: string) => Promise<void>;
  confirm: (force: boolean) => Promise<void>;
  cancel: () => void;
}

function errorMessage(e: MutationError): string {
  if (e.code === 'Conflict') {
    return e.managedBy
      ? `Conflict (owned by "${e.managedBy}"): ${e.message}`
      : e.message;
  }
  return e.message;
}

export function useApplyFlow(): UseApplyFlowReturn {
  const previewing = ref(false);
  const applying = ref(false);
  const dialogVisible = ref(false);
  const entries = ref<DiffEntry[]>([]);
  const hasConflict = ref(false);
  const error = ref<string | null>(null);
  const succeeded = ref(false);

  let pendingRef: ResourceRef | null = null;
  let pendingYaml: string | null = null;

  async function preview(resourceRef: ResourceRef, yaml: string): Promise<void> {
    previewing.value = true;
    error.value = null;
    succeeded.value = false;
    pendingRef = resourceRef;
    pendingYaml = yaml;
    try {
      const result = await previewApply(resourceRef, yaml);
      entries.value = result.entries;
      hasConflict.value = result.hasConflict;
      dialogVisible.value = true;
    } catch (e) {
      error.value = errorMessage(e as MutationError);
    } finally {
      previewing.value = false;
    }
  }

  async function confirm(force: boolean): Promise<void> {
    if (!pendingRef || !pendingYaml) return;
    applying.value = true;
    error.value = null;
    try {
      await applyResource(pendingRef, pendingYaml, force);
      succeeded.value = true;
      dialogVisible.value = false;
    } catch (e) {
      error.value = errorMessage(e as MutationError);
    } finally {
      applying.value = false;
    }
  }

  function cancel(): void {
    dialogVisible.value = false;
  }

  return {
    previewing,
    applying,
    dialogVisible,
    entries,
    hasConflict,
    error,
    succeeded,
    preview,
    confirm,
    cancel,
  };
}
