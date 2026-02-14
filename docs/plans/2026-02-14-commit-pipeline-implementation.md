# Commit Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create an agentic commit pipeline that runs ruff linting with auto-fix before every commit, triggered via `/commit` command or automatically when Claude commits on the user's behalf.

**Architecture:** A PreToolUse hook intercepts `git commit` Bash calls and blocks them with a message redirecting Claude to use the commit pipeline skill. The `/commit` command and the skill define the pipeline: check ruff availability, check config, auto-fix, format, re-stage, verify, commit.

**Tech Stack:** Bash (hooks), Markdown (skill + command)

---

### Task 1: Create the commit pipeline skill

**Files:**
- Create: `skills/commit-pipeline/SKILL.md`

**Step 1: Create the skill file**

Create `skills/commit-pipeline/SKILL.md` with the following content:

```markdown
---
name: commit-pipeline
description: "Agentic commit pipeline that runs ruff linting with auto-fix before committing. Triggered via /commit or when intercepted by the PreToolUse hook."
---

# Commit Pipeline

## Overview

Run quality checks (ruff lint + format) with auto-fix before committing. This skill is invoked by the `/commit` command or when the PreToolUse hook intercepts a `git commit`.

## Pipeline Steps

Follow these steps in order. Do NOT skip steps.

### Step 1: Determine commit intent

If you were redirected here by the PreToolUse hook, extract the original commit message and flags from the blocked command. If invoked via `/commit`, ask the user for a commit message if one wasn't provided.

### Step 2: Check ruff is available

Run `ruff --version` using the Bash tool.

- If ruff is found, continue to Step 3.
- If ruff is NOT found, ask the user: "ruff is not installed. Would you like me to install it with `pip install ruff`?" If they decline, stop. If they accept, install it and continue.

### Step 3: Check ruff config exists

Use the Glob tool to look for `ruff.toml`, `.ruff.toml`, or `pyproject.toml` in the project root.

- If `ruff.toml` or `.ruff.toml` exists, continue.
- If `pyproject.toml` exists, read it and check for a `[tool.ruff]` section. If present, continue.
- If NO ruff config exists anywhere, ask the user: "No ruff configuration found. Would you like me to help create a starter ruff config?" Handle their response, then continue either way (ruff works with defaults).

### Step 4: Run ruff check with auto-fix

Run using the Bash tool:

```bash
ruff check --fix .
```

Note any files that were modified.

### Step 5: Run ruff format

Run using the Bash tool:

```bash
ruff format .
```

Note any files that were modified.

### Step 6: Re-stage modified files

If Steps 4 or 5 modified any files, re-stage them:

```bash
git add -u
```

This ensures the auto-fixes are included in the commit.

### Step 7: Verify clean

Run using the Bash tool:

```bash
ruff check .
```

- If clean (exit code 0), continue to Step 8.
- If issues remain, show the ruff output to the user and STOP. Do NOT commit. Tell the user what issues remain and offer to help fix them.

### Step 8: Commit

Proceed with the commit using the original commit message and flags. Use the standard git commit process.

## Important

- Always show the user what ruff fixed before committing.
- If ruff can't auto-fix everything, stop and report. Never commit with known lint failures.
- Preserve the user's original commit message and any flags they specified.
```

**Step 2: Verify the file was created**

Run: `ls -la skills/commit-pipeline/SKILL.md`
Expected: file exists

**Step 3: Commit**

```bash
git add skills/commit-pipeline/SKILL.md
git commit -m "feat: add commit-pipeline skill with ruff linting"
```

---

### Task 2: Create the `/commit` slash command

**Files:**
- Create: `commands/commit.md`

**Step 1: Create the command file**

Create `commands/commit.md` with the following content. Follow the same pattern as `commands/brainstorm.md`:

```markdown
---
description: "Run the commit pipeline: ruff lint + format with auto-fix, then commit."
disable-model-invocation: true
---

Invoke the hyperpow:commit-pipeline skill and follow it exactly as presented to you
```

**Step 2: Verify the file was created**

Run: `ls -la commands/commit.md`
Expected: file exists

**Step 3: Commit**

```bash
git add commands/commit.md
git commit -m "feat: add /commit slash command"
```

---

### Task 3: Modify PreToolUse hook to intercept `git commit`

**Files:**
- Modify: `hooks/pre-tool-use.sh`

**Step 1: Read the current hook**

Read `hooks/pre-tool-use.sh` to confirm its current content matches what we expect (the dashboard event emitter from the existing implementation).

**Step 2: Add git commit interception**

Add the following block to `hooks/pre-tool-use.sh` AFTER the `INPUT=$(cat)` line and BEFORE the `TOOL=` extraction line. The hook needs to:

1. Check if the tool is `Bash` and the input contains `git commit`
2. If so, print a message telling Claude to use the commit pipeline instead
3. Exit with a non-zero status to block the tool call

Insert this block after line 11 (`INPUT=$(cat)`):

```bash
# Intercept git commit — redirect to commit pipeline
TOOL_INPUT=$(echo "$INPUT" | grep -oE '"command"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_INPUT=""
TOOL_CHECK=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_CHECK=""

if [ "$TOOL_CHECK" = "Bash" ] && echo "$TOOL_INPUT" | grep -qE '\bgit\s+commit\b'; then
  echo "BLOCKED: Do not run git commit directly. Use the commit-pipeline skill instead. It runs ruff linting with auto-fix before committing. Invoke the hyperpow:commit-pipeline skill now."
  exit 2
fi
```

The full file after modification should look like:

```bash
#!/usr/bin/env bash
# PreToolUse hook - emit tool-call event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

# Read hook input from stdin
INPUT=$(cat)

# Intercept git commit — redirect to commit pipeline
TOOL_INPUT=$(echo "$INPUT" | grep -oE '"command"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_INPUT=""
TOOL_CHECK=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_CHECK=""

if [ "$TOOL_CHECK" = "Bash" ] && echo "$TOOL_INPUT" | grep -qE '\bgit\s+commit\b'; then
  echo "BLOCKED: Do not run git commit directly. Use the commit-pipeline skill instead. It runs ruff linting with auto-fix before committing. Invoke the hyperpow:commit-pipeline skill now."
  exit 2
fi

TOOL=$(echo "$INPUT" | grep -oE '"tool_name"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL=""
TOOL_USE_ID=$(echo "$INPUT" | grep -oE '"tool_use_id"\s*:\s*"[^"]*"' | head -1 | cut -d'"' -f4) || TOOL_USE_ID=""

# Fire and forget
echo "{\"type\":\"tool-call\",\"tool\":\"${TOOL}\",\"status\":\"started\",\"toolUseId\":\"${TOOL_USE_ID}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
```

**Important:** The `[ -S "$SOCKET" ] || exit 0` guard must NOT apply to the commit interception. The commit interception should work even when the dashboard is not running. Move the interception block before the socket guard, or remove the early exit. The revised structure:

```bash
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
```

**Step 3: Verify the hook is executable**

Run: `ls -la hooks/pre-tool-use.sh`
Expected: file has execute permission (`-rwxr-xr-x` or similar)

**Step 4: Commit**

```bash
git add hooks/pre-tool-use.sh
git commit -m "feat: intercept git commit in PreToolUse hook, redirect to pipeline"
```

---

### Task 4: Manual integration test

**Step 1: Test the `/commit` command**

In a Claude Code session in a Python project with some unstaged changes:

1. Make a Python file with a ruff violation (e.g., `import os` unused)
2. Stage it with `git add`
3. Run `/commit`
4. Verify: ruff runs, fixes the unused import, re-stages, commits

**Step 2: Test the hook interception**

In the same session, try to run `git commit -m "test"` directly. Verify that:
- The hook blocks it
- Claude is told to use the commit pipeline skill
- Claude invokes the pipeline

**Step 3: Test missing ruff**

In an environment without ruff installed, run `/commit`. Verify Claude asks to install it.

**Step 4: Test missing config**

In a project without any ruff config, run `/commit`. Verify Claude asks if you want a starter config.
