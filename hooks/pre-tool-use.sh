#!/usr/bin/env bash
# PreToolUse hook - emit tool-call event to dashboard + intercept git commit
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Read hook input from stdin
INPUT=$(cat)

# Intercept git commit — redirect to commit pipeline
TOOL_INPUT=$(echo "$INPUT" | grep -oE '"command"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_INPUT=""
TOOL_CHECK=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_CHECK=""

if [ "$TOOL_CHECK" = "Bash" ] && echo "$TOOL_INPUT" | grep -qE '\bgit\s+commit\b'; then
  echo "BLOCKED: Do not run git commit directly. Use the commit-pipeline skill instead. It runs ruff linting with auto-fix before committing. Invoke the hyperpow:commit-pipeline skill now."
  exit 2
fi

# Only emit dashboard events if dashboard is running
[ -S "$SOCKET" ] || exit 0

TOOL=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL=""
TOOL_USE_ID=$(echo "$INPUT" | grep -oE '"tool_use_id"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_USE_ID=""

# Fire and forget
echo "{\"type\":\"tool-call\",\"tool\":\"${TOOL}\",\"status\":\"started\",\"toolUseId\":\"${TOOL_USE_ID}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
