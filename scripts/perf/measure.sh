#!/usr/bin/env bash
# Measures initial pod-list latency and reports metrics as JSON.
#
# Usage:
#   bash scripts/perf/measure.sh [--runs N]
#
# Environment variables (all optional):
#   KIDE_PERF_NS   namespace to list Pods from   (default: kide-perf)
#   KIDE_PERF_RUNS number of timed repetitions   (default: 3)
#
# Output (stdout):
#   JSON object — see schema at the bottom of this file.
# Exit codes:
#   0 success  1 missing prerequisite  2 no pods found
set -euo pipefail

NS="${KIDE_PERF_NS:-kide-perf}"
RUNS="${KIDE_PERF_RUNS:-3}"

# Allow --runs N as a CLI flag too.
while [[ $# -gt 0 ]]; do
  case "$1" in
    --runs) RUNS="$2"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

for cmd in kubectl jq python3; do
  if ! command -v "$cmd" &>/dev/null; then
    echo "ERROR: '$cmd' is required but not found." >&2
    exit 1
  fi
done

# ── count pods (dry-run once to warm DNS / auth) ─────────────────────────────

TOTAL=$(kubectl get pods -n "$NS" --no-headers 2>/dev/null | wc -l | tr -d ' ')
if [[ "$TOTAL" -eq 0 ]]; then
  echo "ERROR: No pods found in namespace '${NS}'. Run seed.sh first." >&2
  exit 2
fi

RUNNING=$(kubectl get pods -n "$NS" --field-selector=status.phase=Running \
  --no-headers 2>/dev/null | wc -l | tr -d ' ')

# ── timed runs ────────────────────────────────────────────────────────────────

log() { echo "[measure] $*" >&2; }

log "Timing ${RUNS} kubectl list runs against namespace '${NS}' (${TOTAL} pods) …"

RAW_MS=()
for ((r = 1; r <= RUNS; r++)); do
  T_START=$(python3 -c 'import time; print(int(time.monotonic_ns() // 1_000_000))')
  kubectl get pods -n "$NS" -o json > /dev/null
  T_END=$(python3 -c 'import time; print(int(time.monotonic_ns() // 1_000_000))')
  ELAPSED=$(( T_END - T_START ))
  RAW_MS+=("$ELAPSED")
  log "  run ${r}: ${ELAPSED} ms"
done

# ── aggregate ─────────────────────────────────────────────────────────────────

python3 - <<PYEOF
import json, statistics, sys

ms   = [${RAW_MS[*]}]
p50  = sorted(ms)[len(ms) // 2]
p99  = sorted(ms)[int(len(ms) * 0.99)] if len(ms) >= 100 else sorted(ms)[-1]
mean = round(sum(ms) / len(ms))

import datetime, platform, subprocess, os

try:
    mem_line = open('/proc/meminfo').readline()          # MemTotal
    mem_total_kb = int(mem_line.split()[1])
except Exception:
    mem_total_kb = None

try:
    node_ver = subprocess.check_output(
        ['kubectl', 'version', '--client', '-o', 'json'], text=True)
    client_version = json.loads(node_ver)['clientVersion']['gitVersion']
except Exception:
    client_version = 'unknown'

result = {
    'timestamp':          datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ'),
    'namespace':          '${NS}',
    'pod_count':          ${TOTAL},
    'running_pods':       ${RUNNING},
    'runs':               len(ms),
    'initial_list_ms': {
        'mean':  mean,
        'p50':   p50,
        'p99':   p99,
        'raw':   ms,
    },
    'host': {
        'platform':        platform.system().lower(),
        'kubectl_version': client_version,
        'mem_total_kb':    mem_total_kb,
    },
}
print(json.dumps(result, indent=2))
PYEOF
