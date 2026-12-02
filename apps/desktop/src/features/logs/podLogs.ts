/**
 * Pure helpers for the pod log dialog: which containers a pod has, whether a
 * previous (pre-restart) log exists, and the stream parameters per mode.
 */
import type { StreamLogsParams } from '../../api/terminal';

export interface PodLogContainer {
  name: string;
  /** Init container (runs before the regular containers). */
  init: boolean;
  restartCount: number;
  /** A terminated earlier instance exists, so `previous=true` can return logs. */
  hasPrevious: boolean;
}

export type LogMode = 'live' | 'previous';

/** Lines of history loaded when a live stream starts. */
export const LIVE_TAIL_LINES = 500;
/** Upper bound for previous-container logs, to keep the view responsive. */
export const PREVIOUS_TAIL_LINES = 5000;

const DEFAULT_CONTAINER_ANNOTATION = 'kubectl.kubernetes.io/default-container';

type Json = Record<string, unknown>;

function asObject(v: unknown): Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : {};
}

function asArray(v: unknown): Json[] {
  return Array.isArray(v) ? v.map(asObject) : [];
}

function parse(rawJson: string): Json | null {
  try {
    return asObject(JSON.parse(rawJson));
  } catch {
    return null;
  }
}

/**
 * Containers of a pod in display order: regular containers first, then init
 * containers. Names come from the spec, so pending pods without statuses are
 * listed too.
 */
export function podLogContainers(rawJson: string): PodLogContainer[] {
  const obj = parse(rawJson);
  if (!obj) return [];
  const spec = asObject(obj['spec']);
  const status = asObject(obj['status']);

  const statusByName = new Map<string, Json>();
  for (const cs of [
    ...asArray(status['containerStatuses']),
    ...asArray(status['initContainerStatuses']),
  ]) {
    if (typeof cs['name'] === 'string') statusByName.set(cs['name'], cs);
  }

  const build = (c: Json, init: boolean): PodLogContainer | null => {
    const name = c['name'];
    if (typeof name !== 'string' || !name) return null;
    const cs = statusByName.get(name) ?? {};
    const restarts = Number(cs['restartCount']);
    const restartCount = Number.isFinite(restarts) ? restarts : 0;
    const lastTerminated = Boolean(asObject(cs['lastState'])['terminated']);
    return { name, init, restartCount, hasPrevious: restartCount > 0 || lastTerminated };
  };

  const result: PodLogContainer[] = [];
  for (const c of asArray(spec['containers'])) {
    const item = build(c, false);
    if (item) result.push(item);
  }
  for (const c of asArray(spec['initContainers'])) {
    const item = build(c, true);
    if (item) result.push(item);
  }
  return result;
}

/**
 * The container shown first: the `kubectl.kubernetes.io/default-container`
 * annotation when it names an existing container, else the first regular one.
 */
export function defaultLogContainer(rawJson: string, containers: PodLogContainer[]): string | null {
  const obj = parse(rawJson);
  const annotations = asObject(asObject(obj?.['metadata'])['annotations']);
  const preferred = annotations[DEFAULT_CONTAINER_ANNOTATION];
  if (typeof preferred === 'string' && containers.some((c) => c.name === preferred)) {
    return preferred;
  }
  return containers.find((c) => !c.init)?.name ?? containers[0]?.name ?? null;
}

/** Stream parameters for a mode: live follows new lines, previous reads the last instance once. */
export function logStreamParams(mode: LogMode): StreamLogsParams {
  return mode === 'live'
    ? { follow: true, previous: false, timestamps: true, tailLines: LIVE_TAIL_LINES, sinceSeconds: null }
    : { follow: false, previous: true, timestamps: true, tailLines: PREVIOUS_TAIL_LINES, sinceSeconds: null };
}

/**
 * `2026-12-02T13:37:26.123456789Z` → `13:37:26.123` (UTC, as sent by the API).
 * Parsed as text: WebKit's `Date` rejects nanosecond fractions.
 */
export function formatLogTimestamp(ts: string): string {
  const m = ts.match(/T(\d{2}:\d{2}:\d{2})(?:\.(\d+))?/);
  if (!m) return ts;
  const ms = (m[2] ?? '').slice(0, 3).padEnd(3, '0');
  return `${m[1]}.${ms}`;
}
