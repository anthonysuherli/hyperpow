#!/usr/bin/env bash
# PostToolUse hook - emit tool-result event to dashboard, track skills and stats
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"
STATE_FILE="/tmp/hyperpow-state.json"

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

# Initialize state file if it doesn't exist
if [ ! -f "$STATE_FILE" ]; then
  echo '{"skills":[],"pipelineStage":"","toolCallCount":0,"agentCount":0}' > "$STATE_FILE"
fi

# Increment tool call count (using a temp file for atomic update)
TOOL_COUNT=$(grep -oE '"toolCallCount"\s*:\s*[0-9]+' "$STATE_FILE" | grep -oE '[0-9]+') || TOOL_COUNT=0
NEW_COUNT=$((TOOL_COUNT + 1))
sed "s/\"toolCallCount\":[0-9]*/\"toolCallCount\":${NEW_COUNT}/" "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"

# If this is a Skill tool call, extract skill name and update state
if [ "$TOOL" = "Skill" ]; then
  TOOL_INPUT=$(echo "$INPUT" | grep -oE '"tool_input"\s*:\s*\{[^}]*\}' | head -1) || TOOL_INPUT=""
  SKILL_FULL=$(echo "$TOOL_INPUT" | grep -oE '"skill"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || SKILL_FULL=""

  if [ -n "$SKILL_FULL" ]; then
    # Extract short name: "superpowers:brainstorming" -> "brainstorming"
    if echo "$SKILL_FULL" | grep -q ":"; then
      SKILL_NAME=$(echo "$SKILL_FULL" | cut -d':' -f2)
    else
      SKILL_NAME="$SKILL_FULL"
    fi

    TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

    # Add skill to state file if not already present
    if ! grep -q "\"name\":\"${SKILL_NAME}\"" "$STATE_FILE" 2>/dev/null; then
      # Insert new skill entry into the skills array
      sed "s/\"skills\":\[/\"skills\":[{\"name\":\"${SKILL_NAME}\",\"invokedAt\":\"${TIMESTAMP}\"},/" "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
      # Clean up malformed JSON: remove leading comma [,{...} and trailing comma ,]
      sed 's/\[,/[/' "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
      sed 's/,]/]/' "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
    fi

    # Update pipeline stage based on skill
    case "$SKILL_NAME" in
      brainstorming|writing-plans|executing-plans)
        sed "s/\"pipelineStage\":\"[^\"]*\"/\"pipelineStage\":\"${SKILL_NAME}\"/" "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
        ;;
      finishing-a-development-branch)
        sed 's/"pipelineStage":"[^"]*"/"pipelineStage":"finishing-branch"/' "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
        ;;
      subagent-driven-development)
        sed 's/"pipelineStage":"[^"]*"/"pipelineStage":"executing-plans"/' "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
        ;;
    esac

    # Emit skill-invoked event to dashboard socket
    if [ -S "$SOCKET" ]; then
      echo "{\"type\":\"skill-invoked\",\"skill\":\"${SKILL_NAME}\",\"timestamp\":\"${TIMESTAMP}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true
    fi
  fi
fi

# Emit tool-result event to dashboard socket
if [ -S "$SOCKET" ]; then
  echo "{\"type\":\"tool-result\",\"tool\":\"${TOOL}\",\"status\":\"${STATUS}\",\"toolUseId\":\"${TOOL_USE_ID}\",\"summary\":\"\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true
fi

exit 0
