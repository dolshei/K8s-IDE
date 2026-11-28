#!/usr/bin/env bash
# Seeds a kind cluster with fake Pods using kwok (Kubernetes WithOut Kubelet).
# kwok simulates nodes/pods without actual container runtime — ideal for perf testing.
#
# Usage:
#   KIDE_PERF_PODS=5000 bash scripts/perf/seed.sh
#
# Environment variables (all optional):
#   KIDE_PERF_CLUSTER   kind cluster name     (default: kide-perf)
#   KIDE_PERF_PODS      number of fake Pods   (default: 5000)
#   KIDE_PERF_NS        namespace             (default: kide-perf)
#   KWOK_VERSION        kwok release tag      (default: v0.7.0)
set -euo pipefail

CLUSTER="${KIDE_PERF_CLUSTER:-kide-perf}"
POD_COUNT="${KIDE_PERF_PODS:-5000}"
NS="${KIDE_PERF_NS:-kide-perf}"
KWOK_VERSION="${KWOK_VERSION:-v0.7.0}"
KWOK_NODE_NAME="kwok-node-0"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

log() { echo "[seed] $*" >&2; }

# ── prerequisites ────────────────────────────────────────────────────────────

for cmd in kind kubectl; do
  if ! command -v "$cmd" &>/dev/null; then
    echo "ERROR: '$cmd' is required but not found." >&2
    exit 1
  fi
done

# ── kind cluster ─────────────────────────────────────────────────────────────

if kind get clusters 2>/dev/null | grep -qx "$CLUSTER"; then
  log "Cluster '$CLUSTER' already exists — skipping creation."
else
  log "Creating kind cluster '$CLUSTER' …"
  kind create cluster --name "$CLUSTER" --wait 60s
fi

kind export kubeconfig --name "$CLUSTER"
log "kubeconfig updated."

# ── kwok CRDs & controller ───────────────────────────────────────────────────

KWOK_BASE="https://github.com/kubernetes-sigs/kwok/releases/download/${KWOK_VERSION}"

log "Installing kwok components (${KWOK_VERSION}) …"
kubectl apply --server-side -f "${KWOK_BASE}/kwok.yaml"
kubectl apply --server-side -f "${KWOK_BASE}/stage-fast.yaml"

log "Waiting for kwok-controller …"
kubectl -n kube-system wait deploy/kwok-controller \
  --for=condition=Available --timeout=90s

# ── fake node ────────────────────────────────────────────────────────────────

log "Creating fake node '${KWOK_NODE_NAME}' …"
kubectl apply -f - <<EOF
apiVersion: v1
kind: Node
metadata:
  name: ${KWOK_NODE_NAME}
  labels:
    type: kwok
    beta.kubernetes.io/arch: amd64
    beta.kubernetes.io/os: linux
    kubernetes.io/arch: amd64
    kubernetes.io/hostname: ${KWOK_NODE_NAME}
    kubernetes.io/os: linux
  annotations:
    kwok.x-k8s.io/node: fake
spec:
  taints:
  - effect: NoSchedule
    key: kwok.x-k8s.io/node
    value: fake
EOF

log "Waiting for fake node to become Ready …"
kubectl wait node/"${KWOK_NODE_NAME}" --for=condition=Ready --timeout=30s

# ── namespace ─────────────────────────────────────────────────────────────────

kubectl create namespace "$NS" --dry-run=client -o yaml | kubectl apply -f -

# ── pods ─────────────────────────────────────────────────────────────────────

log "Generating ${POD_COUNT} fake Pods …"

MANIFEST="$(mktemp /tmp/kide-perf-pods-XXXXXX.yaml)"
trap 'rm -f "$MANIFEST"' EXIT

python3 - <<PYEOF > "$MANIFEST"
import sys
count  = ${POD_COUNT}
ns     = "${NS}"
node   = "${KWOK_NODE_NAME}"
for i in range(count):
    print(f"""---
apiVersion: v1
kind: Pod
metadata:
  name: perf-pod-{i:05d}
  namespace: {ns}
  labels:
    app: kide-perf
    batch: "0"
spec:
  nodeName: {node}
  tolerations:
  - key: kwok.x-k8s.io/node
    operator: Exists
    effect: NoSchedule
  containers:
  - name: app
    image: busybox:1.36
    resources:
      requests:
        cpu: 1m
        memory: 1Mi""")
PYEOF

log "Applying Pods to cluster (this may take a moment) …"
kubectl apply -f "$MANIFEST" --server-side 1>/dev/null

log "Waiting for kwok to mark Pods Running (up to 120s) …"
# kwok marks pods Running once it sees them; poll until count stabilises
for _ in $(seq 1 24); do
  RUNNING=$(kubectl get pods -n "$NS" --field-selector=status.phase=Running \
    --no-headers 2>/dev/null | wc -l | tr -d ' ')
  if [[ "$RUNNING" -ge "$POD_COUNT" ]]; then
    break
  fi
  sleep 5
done

RUNNING=$(kubectl get pods -n "$NS" --field-selector=status.phase=Running \
  --no-headers 2>/dev/null | wc -l | tr -d ' ')

log "Done. ${RUNNING} / ${POD_COUNT} Pods are Running in namespace '${NS}'."
