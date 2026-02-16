#!/usr/bin/env bash
# SessionStart hook for hyperpow plugin

set -euo pipefail

# Determine plugin root directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
PLUGIN_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Read using-hyperpow content
using_hyperpow_content=$(cat "${PLUGIN_ROOT}/skills/using-hyperpow/SKILL.md" 2>&1 || echo "Error reading using-hyperpow skill")

# Escape string for JSON embedding using bash parameter substitution.
# Each ${s//old/new} is a single C-level pass - orders of magnitude
# faster than the character-by-character loop this replaces.
escape_for_json() {
    local s="$1"
    s="${s//\\/\\\\}"
    s="${s//\"/\\\"}"
    s="${s//$'\n'/\\n}"
    s="${s//$'\r'/\\r}"
    s="${s//$'\t'/\\t}"
    printf '%s' "$s"
}

using_hyperpow_escaped=$(escape_for_json "$using_hyperpow_content")

# Output context injection as JSON
cat <<EOF
{
  "hookSpecificOutput": {
    "hookEventName": "SessionStart",
    "additionalContext": "<EXTREMELY_IMPORTANT>\nYou have hyperpow.\n\n**Below is the full content of your 'hyperpow:using-hyperpow' skill - your introduction to using skills. For all other skills, use the 'Skill' tool:**\n\n${using_hyperpow_escaped}\n</EXTREMELY_IMPORTANT>"
  }
}
EOF

exit 0
