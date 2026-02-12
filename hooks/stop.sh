#!/usr/bin/env bash
# Stop hook - emit session-end event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

echo "{\"type\":\"session-end\",\"timestamp\":\"${TIMESTAMP}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
