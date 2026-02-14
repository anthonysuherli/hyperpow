#!/usr/bin/env bash
# PreToolUse hook - emit tool-call event to dashboard, track agent count
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"
STATE_FILE="/tmp/hyperpow-state.json"

# Read hook input from stdin
INPUT=$(cat)

TOOL=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL=""
TOOL_USE_ID=$(echo "$INPUT" | grep -oE '"tool_use_id"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_USE_ID=""

# Initialize state file if it doesn't exist
if [ ! -f "$STATE_FILE" ]; then
  echo '{"skills":[],"pipelineStage":"","toolCallCount":0,"agentCount":0}' > "$STATE_FILE"
fi

# If this is a Task tool call, increment agent count
if [ "$TOOL" = "Task" ]; then
  AGENT_COUNT=$(grep -oE '"agentCount"\s*:\s*[0-9]+' "$STATE_FILE" | grep -oE '[0-9]+') || AGENT_COUNT=0
  NEW_COUNT=$((AGENT_COUNT + 1))
  sed "s/\"agentCount\":[0-9]*/\"agentCount\":${NEW_COUNT}/" "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
fi

# Emit tool-call event to dashboard socket
if [ -S "$SOCKET" ]; then
  echo "{\"type\":\"tool-call\",\"tool\":\"${TOOL}\",\"status\":\"started\",\"toolUseId\":\"${TOOL_USE_ID}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true
fi

exit 0
