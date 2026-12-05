import { describe, expect, it } from 'vitest';
import type { ResourceRef } from '../../../api/resource';
import {
  buildResourceWindowUrl,
  findWatchedResource,
  parseResourceWindowParams,
  resourceWindowLabel,
  resourceWindowTitle,
} from '../params';

const pod: ResourceRef = {
  clusterId: 'docker-desktop',
  group: '',
  version: 'v1',
  kind: 'Pod',
  namespace: 'kube-system',
  name: 'coredns-589f44dc88-x2766',
};

const node: ResourceRef = { ...pod, kind: 'Node', namespace: null, name: 'desktop-control-plane' };

function searchOf(url: string): string {
  return url.slice(url.indexOf('?'));
}

describe('resource window params', () => {
  it('round-trips a namespaced resource through the URL', () => {
    const url = buildResourceWindowUrl(pod);
    expect(url.startsWith('/index.html?')).toBe(true);
    expect(parseResourceWindowParams(searchOf(url))).toEqual(pod);
  });

  it('round-trips a cluster-scoped resource', () => {
    expect(parseResourceWindowParams(searchOf(buildResourceWindowUrl(node)))).toEqual(node);
  });

  it('keeps names with characters that need escaping', () => {
    const odd = { ...pod, group: 'apps.example.com', name: 'a&b=c?d#e' };
    expect(parseResourceWindowParams(searchOf(buildResourceWindowUrl(odd)))).toEqual(odd);
  });

  it('returns null for the main window', () => {
    expect(parseResourceWindowParams('')).toBeNull();
    expect(parseResourceWindowParams('?foo=bar')).toBeNull();
  });

  it('returns null for a malformed or incomplete ref', () => {
    expect(parseResourceWindowParams('?view=resource')).toBeNull();
    expect(parseResourceWindowParams('?view=resource&ref=%7Bnope')).toBeNull();
    const noName = new URLSearchParams({ view: 'resource', ref: JSON.stringify({ ...pod, name: '' }) });
    expect(parseResourceWindowParams(`?${noName}`)).toBeNull();
    const badNs = new URLSearchParams({ view: 'resource', ref: JSON.stringify({ ...pod, namespace: 3 }) });
    expect(parseResourceWindowParams(`?${badNs}`)).toBeNull();
  });

  it('treats a missing namespace as cluster-scoped', () => {
    const rest: Partial<ResourceRef> = { ...node };
    delete rest.namespace;
    const params = new URLSearchParams({ view: 'resource', ref: JSON.stringify(rest) });
    expect(parseResourceWindowParams(`?${params}`)).toEqual(node);
  });
});

describe('resourceWindowLabel', () => {
  it('is stable and uses only allowed label characters', () => {
    const label = resourceWindowLabel(pod);
    expect(label).toBe(resourceWindowLabel({ ...pod }));
    expect(label).toMatch(/^resource-[0-9a-f]{8}$/);
  });

  it('differs per resource and per cluster', () => {
    expect(resourceWindowLabel(pod)).not.toBe(resourceWindowLabel({ ...pod, name: 'other' }));
    expect(resourceWindowLabel(pod)).not.toBe(resourceWindowLabel({ ...pod, clusterId: 'prod' }));
  });
});

describe('resourceWindowTitle', () => {
  it('shows kind and namespace/name', () => {
    expect(resourceWindowTitle(pod)).toBe('Pod kube-system/coredns-589f44dc88-x2766');
    expect(resourceWindowTitle(node)).toBe('Node desktop-control-plane');
  });
});

describe('findWatchedResource', () => {
  const row = (name: string | null | undefined, ns: string | null | undefined) => ({
    rawJson: '{}',
    name: name ?? '',
    namespace: ns ?? null,
    uid: `${ns ?? ''}/${name}`,
    resourceVersion: '1',
    creationTimestamp: null,
    labels: [],
  });

  it('matches by name and namespace', () => {
    const rows = [row(pod.name, 'default'), row(pod.name, 'kube-system'), row('other', 'kube-system')];
    expect(findWatchedResource(rows, pod)?.uid).toBe(`kube-system/${pod.name}`);
  });

  it('matches cluster-scoped objects and returns null when absent', () => {
    expect(findWatchedResource([row(node.name, null)], node)?.name).toBe(node.name);
    expect(findWatchedResource([row('x', null)], node)).toBeNull();
  });
});
