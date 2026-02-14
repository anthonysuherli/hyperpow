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
