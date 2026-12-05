import type { ResourceObject, ResourceRef } from '../../api/resource';

/** Query value of `view` that makes the app show one resource instead of the full shell. */
export const RESOURCE_WINDOW_VIEW = 'resource';

/** Window label prefix; the capability file grants `resource-*` windows. */
export const RESOURCE_WINDOW_LABEL_PREFIX = 'resource-';

/** App-relative URL that opens the app showing only this resource. */
export function buildResourceWindowUrl(ref: ResourceRef): string {
  const params = new URLSearchParams({
    view: RESOURCE_WINDOW_VIEW,
    ref: JSON.stringify(ref),
  });
  return `/index.html?${params.toString()}`;
}

function isStringOrNull(v: unknown): v is string | null {
  return v === null || typeof v === 'string';
}

/**
 * Reads the resource a standalone window should show from `location.search`.
 * Returns null for the main window or a malformed query.
 */
export function parseResourceWindowParams(search: string): ResourceRef | null {
  const params = new URLSearchParams(search);
  if (params.get('view') !== RESOURCE_WINDOW_VIEW) return null;
  const raw = params.get('ref');
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const o = value as Record<string, unknown>;
  if (
    typeof o.clusterId !== 'string' || o.clusterId === '' ||
    typeof o.group !== 'string' ||
    typeof o.version !== 'string' || o.version === '' ||
    typeof o.kind !== 'string' || o.kind === '' ||
    !isStringOrNull(o.namespace ?? null) ||
    typeof o.name !== 'string' || o.name === ''
  ) {
    return null;
  }
  return {
    clusterId: o.clusterId,
    group: o.group,
    version: o.version,
    kind: o.kind,
    namespace: (o.namespace as string | null | undefined) ?? null,
    name: o.name,
  };
}

/** 32-bit FNV-1a, enough to give each resource its own stable window label. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Stable window label for a resource, so opening it twice focuses the first
 * window. Labels allow only `a-zA-Z0-9-/:_`, hence the hash.
 */
export function resourceWindowLabel(ref: ResourceRef): string {
  const key = [ref.clusterId, ref.group, ref.version, ref.kind, ref.namespace ?? '', ref.name].join('\u0000');
  return `${RESOURCE_WINDOW_LABEL_PREFIX}${fnv1a(key)}`;
}

/** Window title: `Kind namespace/name`. */
export function resourceWindowTitle(ref: ResourceRef): string {
  return ref.namespace ? `${ref.kind} ${ref.namespace}/${ref.name}` : `${ref.kind} ${ref.name}`;
}

/** The watched object a resource window shows, matched by name and namespace. */
export function findWatchedResource(
  rows: readonly ResourceObject[],
  ref: ResourceRef,
): ResourceObject | null {
  const ns = ref.namespace ?? null;
  return rows.find((r) => r.name === ref.name && (r.namespace ?? null) === ns) ?? null;
}
