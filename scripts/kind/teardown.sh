#!/usr/bin/env bash
# Deletes the local kind cluster created by setup.sh.
set -euo pipefail

CLUSTER_NAME="${KIDE_CLUSTER:-kide-dev}"

if ! command -v kind &>/dev/null; then
  echo "kind not found." >&2
  exit 1
fi

if kind get clusters 2>/dev/null | grep -qx "$CLUSTER_NAME"; then
  kind delete cluster --name "$CLUSTER_NAME"
  echo "Cluster '$CLUSTER_NAME' deleted."
else
  echo "Cluster '$CLUSTER_NAME' not found — nothing to do."
fi
