# Status Command & Real-Time Skill Tracking Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a `/status` command showing session state and improve dashboard skill tracking with real-time hook events.

**Architecture:** Hooks write skill/agent/tool data to a shared state file (`/tmp/hyperpow-state.json`) and emit `skill-invoked` events to the dashboard socket. The `/status` command reads the state file. The dashboard store handles the new event type with deduplication against log-parser data.

**Tech Stack:** Bash (hooks), TypeScript/Vitest (dashboard), Markdown (command)

---

### Task 1: Add `skill-invoked` event to dashboard types

**Files:**
- Modify: `dashboard/src/types.ts:2-6`

**Step 1: Write the failing test**

Add to `dashboard/src/store.test.ts` after the existing "tracks supporting skills in activeSkills" test (after line 159):

```typescript
  it("handles skill-invoked hook event", () => {
    store.handleHookEvent({
      type: "skill-invoked",
      skill: "brainstorming",
      timestamp: "2026-01-01T00:00:01Z",
    });
    const state = store.getState();
    expect(state.pipeline[0]!.status).toBe("active");
    expect(state.activeSkills).toHaveLength(1);
    expect(state.activeSkills[0]!.name).toBe("brainstorming");
  });
```

**Step 2: Run test to verify it fails**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: TypeScript compilation error — `skill-invoked` is not a valid `HookEvent` type.

**Step 3: Add the type to `HookEvent`**

In `dashboard/src/types.ts`, add a new union member after line 5 (the `tool-result` line):

```typescript
  | { type: "skill-invoked"; skill: string; timestamp: string }
```

The full `HookEvent` type becomes:
```typescript
export type HookEvent =
  | { type: "session-start"; timestamp: string; projectDir: string }
  | { type: "tool-call"; tool: string; status: "started"; agentId?: string; toolUseId: string }
  | { type: "tool-result"; tool: string; status: "success" | "error"; agentId?: string; toolUseId: string; summary: string }
  | { type: "skill-invoked"; skill: string; timestamp: string }
  | { type: "session-end"; timestamp: string };
```

**Step 4: Run test to verify it still fails**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: Test still fails — store doesn't handle the new event type yet. The test should compile now but `pipeline[0].status` will be `"inactive"`.

**Step 5: Commit type change only**

```bash
git add dashboard/src/types.ts dashboard/src/store.test.ts
git commit -m "feat(types): add skill-invoked to HookEvent union with failing test"
```

---

### Task 2: Handle `skill-invoked` event in store

**Files:**
- Modify: `dashboard/src/store.ts:82-134`

**Step 1: Verify the test from Task 1 still fails**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: "handles skill-invoked hook event" fails — `pipeline[0].status` is `"inactive"`.

**Step 2: Add `skill-invoked` case to `handleHookEvent`**

In `dashboard/src/store.ts`, add a new case inside the `switch (event.type)` block, before the closing `}` of `handleHookEvent` (after line 132, before line 133):

```typescript
      case "skill-invoked": {
        const skillName = event.skill.includes(":")
          ? event.skill.split(":")[1]!
          : event.skill;
        const targetStage = SKILL_TO_STAGE[skillName];

        const alreadyTracked = state.activeSkills.some(
          (s) => s.name === skillName,
        );

        const updatedPipeline = targetStage
          ? state.pipeline.map((p) =>
              p.stage === targetStage ? { ...p, status: "active" as const } : p
            )
          : state.pipeline;

        state = {
          ...state,
          pipeline: updatedPipeline,
          activeSkills: alreadyTracked
            ? state.activeSkills
            : [
                ...state.activeSkills,
                { name: skillName, startedAt: Date.now() },
              ],
        };
        break;
      }
```

**Step 3: Run test to verify it passes**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: All tests pass including "handles skill-invoked hook event".

**Step 4: Commit**

```bash
git add dashboard/src/store.ts
git commit -m "feat(store): handle skill-invoked hook event with pipeline update"
```

---

### Task 3: Add deduplication test for skill-invoked

**Files:**
- Modify: `dashboard/src/store.test.ts`

**Step 1: Write the failing test**

Add after the test from Task 1 in `dashboard/src/store.test.ts`:

```typescript
  it("deduplicates skill-invoked events", () => {
    store.handleHookEvent({
      type: "skill-invoked",
      skill: "brainstorming",
      timestamp: "2026-01-01T00:00:01Z",
    });
    store.handleHookEvent({
      type: "skill-invoked",
      skill: "brainstorming",
      timestamp: "2026-01-01T00:00:05Z",
    });
    const state = store.getState();
    expect(state.activeSkills).toHaveLength(1);
  });

  it("deduplicates between hook event and log message", () => {
    store.handleHookEvent({
      type: "skill-invoked",
      skill: "brainstorming",
      timestamp: "2026-01-01T00:00:01Z",
    });
    store.handleLogMessage({
      uuid: "msg-1",
      timestamp: "2026-01-01T00:00:02Z",
      type: "assistant",
      toolName: "Skill",
      toolInput: { skill: "superpowers:brainstorming" },
    });
    const state = store.getState();
    expect(state.activeSkills).toHaveLength(1);
  });
```

**Step 2: Run tests to check**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: "deduplicates skill-invoked events" should PASS (store already deduplicates in Task 2). "deduplicates between hook event and log message" should FAIL — `handleLogMessage` doesn't deduplicate.

**Step 3: Add deduplication to `handleLogMessage`**

In `dashboard/src/store.ts`, modify the Skill handling block in `handleLogMessage` (around line 149-169). Wrap the `activeSkills` push with a dedup check:

Replace lines 161-168:
```typescript
      state = {
        ...state,
        pipeline: updatedPipeline,
        activeSkills: [
          ...state.activeSkills,
          { name: skillName, startedAt: Date.now() } satisfies ActiveSkill,
        ],
      };
```

With:
```typescript
      const alreadyTracked = state.activeSkills.some(
        (s) => s.name === skillName,
      );

      state = {
        ...state,
        pipeline: updatedPipeline,
        activeSkills: alreadyTracked
          ? state.activeSkills
          : [
              ...state.activeSkills,
              { name: skillName, startedAt: Date.now() } satisfies ActiveSkill,
            ],
      };
```

**Step 4: Run tests to verify all pass**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: All tests pass.

**Step 5: Run full test suite**

Run: `cd dashboard && npm test`
Expected: All 43+ tests pass.

**Step 6: Commit**

```bash
git add dashboard/src/store.ts dashboard/src/store.test.ts
git commit -m "feat(store): deduplicate skill tracking between hook events and log messages"
```

---

### Task 4: Update `post-tool-use.sh` to detect Skill calls and write state file

**Files:**
- Modify: `hooks/post-tool-use.sh`

**Step 1: Update the hook**

Replace `hooks/post-tool-use.sh` with:

```bash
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
      # Clean up potential leading comma after opening bracket: [{...},]  is fine, but [,{...}] is not
      sed 's/\[,/[/' "$STATE_FILE" > "${STATE_FILE}.tmp" && mv "${STATE_FILE}.tmp" "$STATE_FILE"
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
```

**Step 2: Verify the hook is syntactically valid**

Run: `bash -n hooks/post-tool-use.sh && echo "OK"`
Expected: `OK`

**Step 3: Commit**

```bash
git add hooks/post-tool-use.sh
git commit -m "feat(hooks): detect Skill calls, write state file, emit skill-invoked event"
```

---

### Task 5: Update `pre-tool-use.sh` to track agent count

**Files:**
- Modify: `hooks/pre-tool-use.sh`

**Step 1: Update the hook**

Replace `hooks/pre-tool-use.sh` with:

```bash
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
```

**Step 2: Verify syntax**

Run: `bash -n hooks/pre-tool-use.sh && echo "OK"`
Expected: `OK`

**Step 3: Commit**

```bash
git add hooks/pre-tool-use.sh
git commit -m "feat(hooks): track agent count in state file on Task tool calls"
```

---

### Task 6: Create `/status` slash command

**Files:**
- Create: `commands/status.md`

**Step 1: Create the command file**

Create `commands/status.md`:

```markdown
---
description: Show current session status including workflow pipeline, active skills, and session stats
---

Read the file `/tmp/hyperpow-state.json`. If it does not exist, respond with:

"No active session. Start working to see status."

If it exists, parse the JSON and display the session status in this exact format:

```
Workflow Pipeline:  brainstorming [status] → writing-plans [status] → executing-plans [status] → finishing [status]
Active Skills:      [list of skill names with relative time since invocation]
Session Stats:      [toolCallCount] tool calls, [agentCount] agents
```

For the pipeline, mark stages based on the `pipelineStage` field:
- Stages before the current stage: show ✔ after the name
- The current active stage: show ◀ after the name
- Stages after the current stage: show as-is (no marker)
- If pipelineStage is empty, show all stages unmarked

For active skills, list each skill from the `skills` array with its name and how long ago it was invoked (e.g., "2m ago", "1h ago") calculated from the `invokedAt` timestamp.
```

**Step 2: Verify the file is valid YAML frontmatter**

Run: `head -3 commands/status.md`
Expected: Shows `---`, `description:` line, `---`

**Step 3: Commit**

```bash
git add commands/status.md
git commit -m "feat(commands): add /status slash command"
```

---

### Task 7: Run full test suite and verify

**Step 1: Run all dashboard tests**

Run: `cd dashboard && npm test`
Expected: All tests pass (43 original + 3 new = 46 tests).

**Step 2: Verify hook syntax**

Run: `bash -n hooks/pre-tool-use.sh && bash -n hooks/post-tool-use.sh && bash -n hooks/stop.sh && bash -n hooks/session-start.sh && echo "All hooks valid"`
Expected: `All hooks valid`

**Step 3: Verify command file exists and has correct frontmatter**

Run: `head -3 commands/status.md`
Expected: Valid YAML frontmatter with description field.
