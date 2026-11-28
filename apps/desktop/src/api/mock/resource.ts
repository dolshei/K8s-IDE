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

// ── API stubs ────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function listKinds(_clusterId: string): Promise<ResourceKindInfo[]> {
  return Promise.resolve(MOCK_KINDS);
}

export function getResource(resourceRef: ResourceRef): Promise<ResourceObject | null> {
  if (resourceRef.name == null) return Promise.resolve(null);
  return Promise.resolve(makeMockPod(0));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function subscribeResourceList(_resourceRef: ResourceRef): Promise<SubscriptionId> {
  return Promise.resolve(`mock-sub-${Date.now()}`);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function unsubscribeResourceList(_subscriptionId: SubscriptionId): Promise<void> {}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canI(_verb: string, _resourceRef: ResourceRef): Promise<CanIResult> {
  return Promise.resolve({ allowed: true, reason: null });
}

export const resourceEvents = {
  resourceEvent: {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    listen: (_cb: unknown) => Promise.resolve(() => {}),
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    once: (_cb: unknown) => Promise.resolve(() => {}),
  },
};

/** Exposed for performance tests: returns `count` mock pod objects. */
export { makeMockPods };
