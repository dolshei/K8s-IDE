import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { useEditorStore } from '../useEditorStore';
import type { ResourceRef } from '@kide/bindings';

const makeRef = (name: string): ResourceRef => ({
  clusterId: 'test-cluster',
  group: 'apps',
  version: 'v1',
  kind: 'Deployment',
  namespace: 'default',
  name,
});

describe('useEditorStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('opens a new session and sets it active', () => {
    const store = useEditorStore();
    const ref = makeRef('my-deploy');
    const id = store.openSession(ref, 'spec:\n  replicas: 1\n');
    expect(store.sessions.has(id)).toBe(true);
    expect(store.activeSessionId).toBe(id);
    expect(store.sessions.get(id)!.yaml).toBe('spec:\n  replicas: 1\n');
    expect(store.sessions.get(id)!.dirty).toBe(false);
  });

  it('opening the same resource twice reuses the existing session', () => {
    const store = useEditorStore();
    const ref = makeRef('my-deploy');
    const id1 = store.openSession(ref, 'yaml1');
    const id2 = store.openSession(ref, 'yaml2');
    expect(id1).toBe(id2);
    // Second open does not overwrite content.
    expect(store.sessions.get(id1)!.yaml).toBe('yaml1');
  });

  it('updateYaml marks session dirty', () => {
    const store = useEditorStore();
    const id = store.openSession(makeRef('dep'), 'original');
    store.updateYaml(id, 'modified');
    expect(store.sessions.get(id)!.yaml).toBe('modified');
    expect(store.sessions.get(id)!.dirty).toBe(true);
  });

  it('markSaved clears dirty flag', () => {
    const store = useEditorStore();
    const id = store.openSession(makeRef('dep'), 'original');
    store.updateYaml(id, 'modified');
    store.markSaved(id);
    expect(store.sessions.get(id)!.dirty).toBe(false);
  });

  it('closes a session and updates activeSessionId', () => {
    const store = useEditorStore();
    const id1 = store.openSession(makeRef('a'), 'a');
    const id2 = store.openSession(makeRef('b'), 'b');
    expect(store.activeSessionId).toBe(id2);
    store.closeSession(id2);
    expect(store.sessions.has(id2)).toBe(false);
    expect(store.activeSessionId).toBe(id1);
  });

  it('activeSessionId is null when all sessions closed', () => {
    const store = useEditorStore();
    const id = store.openSession(makeRef('dep'), 'yaml');
    store.closeSession(id);
    expect(store.activeSessionId).toBeNull();
  });

  it('setLoading and setError update session fields', () => {
    const store = useEditorStore();
    const id = store.openSession(makeRef('dep'), 'yaml');
    store.setLoading(id, true);
    expect(store.sessions.get(id)!.loading).toBe(true);
    store.setError(id, 'something went wrong');
    expect(store.sessions.get(id)!.error).toBe('something went wrong');
    store.setError(id, null);
    expect(store.sessions.get(id)!.error).toBeNull();
  });
});
