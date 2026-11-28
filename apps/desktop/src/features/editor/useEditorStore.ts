import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { ResourceRef } from '@kide/bindings';

export interface EditorSession {
  resourceRef: ResourceRef;
  /** Current text in the editor (may differ from last-saved). */
  yaml: string;
  /** True while a preview or apply request is in-flight. */
  loading: boolean;
  /** Last error message, if any. */
  error: string | null;
  /** True when the editor content differs from the saved/original value. */
  dirty: boolean;
}

export const useEditorStore = defineStore('editor', () => {
  /** Open editor sessions keyed by a stable session id. */
  const sessions = ref<Map<string, EditorSession>>(new Map());

  /** Id of the currently focused session (the tab the user is editing). */
  const activeSessionId = ref<string | null>(null);

  function sessionKey(ref: ResourceRef): string {
    return [ref.clusterId, ref.namespace ?? '', ref.group, ref.version, ref.kind, ref.name ?? ''].join('/');
  }

  function openSession(resourceRef: ResourceRef, yaml: string): string {
    const id = sessionKey(resourceRef);
    if (!sessions.value.has(id)) {
      sessions.value.set(id, {
        resourceRef,
        yaml,
        loading: false,
        error: null,
        dirty: false,
      });
    }
    activeSessionId.value = id;
    return id;
  }

  function closeSession(id: string): void {
    sessions.value.delete(id);
    if (activeSessionId.value === id) {
      const remaining = [...sessions.value.keys()];
      activeSessionId.value = remaining.at(-1) ?? null;
    }
  }

  function updateYaml(id: string, yaml: string): void {
    const s = sessions.value.get(id);
    if (s) {
      s.yaml = yaml;
      s.dirty = true;
    }
  }

  function setLoading(id: string, loading: boolean): void {
    const s = sessions.value.get(id);
    if (s) s.loading = loading;
  }

  function setError(id: string, error: string | null): void {
    const s = sessions.value.get(id);
    if (s) s.error = error;
  }

  function markSaved(id: string): void {
    const s = sessions.value.get(id);
    if (s) s.dirty = false;
  }

  return {
    sessions,
    activeSessionId,
    sessionKey,
    openSession,
    closeSession,
    updateYaml,
    setLoading,
    setError,
    markSaved,
  };
});
