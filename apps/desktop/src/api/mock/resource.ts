import type {
  ResourceKindInfo,
  ResourceObject,
  CanIResult,
  SubscriptionId,
  ResourceRef,
} from '../resource';

// ── Static kind catalog ──────────────────────────────────────────────────────

const MOCK_KINDS: ResourceKindInfo[] = [
  {
    group: '',
    version: 'v1',
    kind: 'Pod',
    plural: 'pods',
    namespaced: true,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Ready', jsonPath: '.status.containerStatuses[0].ready', columnType: 'string', priority: 0 },
      { name: 'Status', jsonPath: '.status.phase', columnType: 'string', priority: 0 },
      { name: 'Restarts', jsonPath: '.status.containerStatuses[0].restartCount', columnType: 'integer', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: 'apps',
    version: 'v1',
    kind: 'Deployment',
    plural: 'deployments',
    namespaced: true,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Ready', jsonPath: '.status.readyReplicas', columnType: 'integer', priority: 0 },
      { name: 'Up-to-date', jsonPath: '.status.updatedReplicas', columnType: 'integer', priority: 0 },
      { name: 'Available', jsonPath: '.status.availableReplicas', columnType: 'integer', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: 'apps',
    version: 'v1',
    kind: 'StatefulSet',
    plural: 'statefulsets',
    namespaced: true,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Ready', jsonPath: '.status.readyReplicas', columnType: 'integer', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: '',
    version: 'v1',
    kind: 'Service',
    plural: 'services',
    namespaced: true,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Type', jsonPath: '.spec.type', columnType: 'string', priority: 0 },
      { name: 'ClusterIP', jsonPath: '.spec.clusterIP', columnType: 'string', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: '',
    version: 'v1',
    kind: 'ConfigMap',
    plural: 'configmaps',
    namespaced: true,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: '',
    version: 'v1',
    kind: 'Secret',
    plural: 'secrets',
    namespaced: true,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Type', jsonPath: '.type', columnType: 'string', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: '',
    version: 'v1',
    kind: 'Namespace',
    plural: 'namespaces',
    namespaced: false,
    verbs: ['list', 'get', 'watch', 'create', 'update', 'patch', 'delete'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Status', jsonPath: '.status.phase', columnType: 'string', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
  {
    group: '',
    version: 'v1',
    kind: 'Node',
    plural: 'nodes',
    namespaced: false,
    verbs: ['list', 'get', 'watch'],
    printerColumns: [
      { name: 'Name', jsonPath: '.metadata.name', columnType: 'string', priority: 0 },
      { name: 'Status', jsonPath: '.status.conditions[-1].type', columnType: 'string', priority: 0 },
      { name: 'Age', jsonPath: '.metadata.creationTimestamp', columnType: 'date', priority: 0 },
    ],
  },
];

// ── Mock pod factory (up to 5,000 pods for perf testing) ─────────────────────

const PHASES = ['Running', 'Pending', 'Failed', 'Succeeded'];
const NAMESPACES = ['default', 'kube-system', 'monitoring', 'production', 'staging'];

function makeMockPod(index: number): ResourceObject {
  const phase = PHASES[index % PHASES.length];
  const ns = NAMESPACES[index % NAMESPACES.length];
  const name = `mock-pod-${String(index).padStart(5, '0')}`;
  const uid = `uid-mock-${String(index).padStart(8, '0')}`;
  const ts = new Date(Date.now() - index * 1000).toISOString();
  return {
    rawJson: JSON.stringify({
      apiVersion: 'v1',
      kind: 'Pod',
      metadata: { name, namespace: ns, uid, resourceVersion: String(index), creationTimestamp: ts },
      status: { phase },
    }),
    name,
    namespace: ns,
    uid,
    resourceVersion: String(index),
    creationTimestamp: ts,
    labels: [{ key: 'app', value: `app-${index % 10}` }],
  };
}

// Generate lazily to avoid allocating 5,000 objects at module load.
function makeMockPods(count: number): ResourceObject[] {
  return Array.from({ length: count }, (_, i) => makeMockPod(i));
}

// ── Mock event bus ────────────────────────────────────────────────────────────

type ResourceEventPayload =
  | { type: 'ADDED'; subscriptionId: SubscriptionId; object: ResourceObject }
  | { type: 'MODIFIED'; subscriptionId: SubscriptionId; object: ResourceObject }
  | { type: 'DELETED'; subscriptionId: SubscriptionId; uid: string }
  | { type: 'SYNCED'; subscriptionId: SubscriptionId };

type EventCallback = (event: { payload: ResourceEventPayload }) => void;
const listeners = new Set<EventCallback>();

function emitEvent(payload: ResourceEventPayload): void {
  listeners.forEach((cb) => cb({ payload }));
}

// ── API stubs ────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function listKinds(_clusterId: string): Promise<ResourceKindInfo[]> {
  return Promise.resolve(MOCK_KINDS);
}

export function getResource(resourceRef: ResourceRef): Promise<ResourceObject | null> {
  if (resourceRef.name == null) return Promise.resolve(null);
  return Promise.resolve(makeMockPod(0));
}

export function subscribeResourceList(resourceRef: ResourceRef): Promise<SubscriptionId> {
  const subId: SubscriptionId = `mock-sub-${Date.now()}`;

  setTimeout(() => {
    if (resourceRef.kind === 'Pod') {
      const pods = makeMockPods(5000);
      for (const pod of pods) {
        emitEvent({ type: 'ADDED', subscriptionId: subId, object: pod });
      }
    } else {
      const objects = makeMockObjectsForKind(resourceRef.kind);
      for (const obj of objects) {
        emitEvent({ type: 'ADDED', subscriptionId: subId, object: obj });
      }
    }
    emitEvent({ type: 'SYNCED', subscriptionId: subId });
  }, 80);

  return Promise.resolve(subId);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function unsubscribeResourceList(_subscriptionId: SubscriptionId): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canI(_verb: string, _resourceRef: ResourceRef): Promise<CanIResult> {
  return Promise.resolve({ allowed: true, reason: null });
}

export const resourceEvents = {
  resourceEvent: {
    listen: (cb: EventCallback) => {
      listeners.add(cb);
      return Promise.resolve(() => { listeners.delete(cb); });
    },
    once: (cb: EventCallback) => {
      const wrapper: EventCallback = (e) => { cb(e); listeners.delete(wrapper); };
      listeners.add(wrapper);
      return Promise.resolve(() => { listeners.delete(wrapper); });
    },
  },
};

// ── Mock object factory for non-Pod kinds ─────────────────────────────────────

function makeMockObjectsForKind(kind: string): ResourceObject[] {
  const count = 15;
  return Array.from({ length: count }, (_, i) => {
    const name = `mock-${kind.toLowerCase()}-${String(i).padStart(3, '0')}`;
    const uid = `uid-${kind.toLowerCase()}-${String(i).padStart(6, '0')}`;
    const ts = new Date(Date.now() - i * 60000).toISOString();
    const ns = ['default', 'kube-system', 'monitoring'][i % 3];
    return {
      rawJson: JSON.stringify({
        apiVersion: 'v1',
        kind,
        metadata: { name, namespace: ns, uid, resourceVersion: String(i), creationTimestamp: ts },
      }),
      name,
      namespace: ns,
      uid,
      resourceVersion: String(i),
      creationTimestamp: ts,
      labels: [],
    };
  });
}

/** Exposed for performance tests: returns `count` mock pod objects. */
export { makeMockPods };
