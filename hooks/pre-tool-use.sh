#!/usr/bin/env bash
# PreToolUse hook - emit tool-call event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

# Read hook input from stdin
INPUT=$(cat)

TOOL=$(echo "$INPUT" | grep -o '"tool_name":"[^"]*"' | head -1 | cut -d'"' -f4)
TOOL_USE_ID=$(echo "$INPUT" | grep -o '"tool_use_id":"[^"]*"' | head -1 | cut -d'"' -f4)

# Fire and forget
echo "{\"type\":\"tool-call\",\"tool\":\"${TOOL}\",\"status\":\"started\",\"toolUseId\":\"${TOOL_USE_ID}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
