# Agentic Commit Pipeline Design

**Goal:** Create a commit pipeline that runs ruff linting with auto-fix before every commit, triggered via `/commit` command or automatically when Claude commits on the user's behalf.

## Trigger Mechanism

Two entry points, same pipeline:

### `/commit` command (`commands/commit.md`)
A slash command the user invokes explicitly. Instructs Claude to follow the commit pipeline steps rather than running a raw `git commit`.

### PreToolUse hook (`hooks/pre-tool-use.sh`)
Extended to detect when the `Bash` tool input contains a `git commit` command. When detected, blocks the tool call (non-zero exit + message telling Claude to use the commit pipeline instead). Catches Claude committing on the user's behalf.

The hook doesn't run the pipeline itself — it redirects Claude to follow the pipeline defined in the commit skill.

## Pipeline Flow

The `/commit` command instructs Claude to follow these steps in order:

1. **Check ruff is available** — run `ruff --version`. If not found, ask the user if they want to install it (`pip install ruff`). Stop if they decline.

2. **Check ruff config exists** — look for `ruff.toml`, `.ruff.toml`, or `pyproject.toml` with `[tool.ruff]` in the project root. If none found, ask the user if they want help creating a starter config. Continue either way (ruff works fine with defaults).

3. **Run `ruff check --fix`** — auto-fix what it can.

4. **Run `ruff format`** — auto-format.

5. **Re-stage any modified files** — `git add` the files that ruff touched so the fixes are included in the commit.

6. **Verify clean** — run `ruff check` one more time (no `--fix`). If issues remain, show the output and stop. Don't commit.

7. **Commit** — proceed with the original `git commit` command (preserving the user's message, flags, etc.).

## Configuration

- Use existing ruff config (`ruff.toml`, `.ruff.toml`, or `pyproject.toml` with `[tool.ruff]`).
- If no config exists, ask the user if they want help creating a starter config.
- Ruff works fine with defaults, so the pipeline continues regardless.

## Scope

TBD — whether ruff checks only staged files or the entire project. To be decided during implementation.

## Files Changed

- **`commands/commit.md`** (new) — slash command delegating to the commit pipeline skill
- **`skills/commit-pipeline/SKILL.md`** (new) — skill definition with detailed pipeline logic
- **`hooks/pre-tool-use.sh`** (modified) — detect `git commit` in Bash tool calls, block and redirect to pipeline

## Testing

- **Hook interception:** manually verify that `git commit` via Bash tool is blocked and redirected.
- **Pipeline flow:** invoke `/commit` in a session with intentional ruff violations, verify auto-fix and commit.
- **Missing ruff:** test behavior when ruff is not installed.
- **Missing config:** test the prompt to create a starter config.
