#!/usr/bin/env bash
# PostToolUse hook - emit tool-result event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

# Read hook input from stdin
INPUT=$(cat)

TOOL=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL=""
TOOL_USE_ID=$(echo "$INPUT" | grep -oE '"tool_use_id"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_USE_ID=""
IS_ERROR=$(echo "$INPUT" | grep -oE '"is_error"\s*:\s*(true|false)' | head -1 | grep -o 'true\|false') || IS_ERROR="false"

if [ "$IS_ERROR" = "true" ]; then
  STATUS="error"
else
  STATUS="success"
fi

# Fire and forget
echo "{\"type\":\"tool-result\",\"tool\":\"${TOOL}\",\"status\":\"${STATUS}\",\"toolUseId\":\"${TOOL_USE_ID}\",\"summary\":\"\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
