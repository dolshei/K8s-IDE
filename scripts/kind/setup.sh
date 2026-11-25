#!/usr/bin/env bash
# Creates a local kind cluster for kide-core integration testing.
# Requires: kind (https://kind.sigs.k8s.io/), kubectl
set -euo pipefail

CLUSTER_NAME="${KIDE_CLUSTER:-kide-dev}"
KIND_VERSION="v1.33.0"

if ! command -v kind &>/dev/null; then
  echo "kind not found. Install from https://kind.sigs.k8s.io/" >&2
  exit 1
fi

if kind get clusters 2>/dev/null | grep -qx "$CLUSTER_NAME"; then
  echo "Cluster '$CLUSTER_NAME' already exists — skipping creation."
else
  kind create cluster --name "$CLUSTER_NAME" --image "kindest/node:${KIND_VERSION}"
  echo "Cluster '$CLUSTER_NAME' created."
fi

kind export kubeconfig --name "$CLUSTER_NAME"
echo "kubeconfig updated. Run 'kubectl cluster-info' to verify."
