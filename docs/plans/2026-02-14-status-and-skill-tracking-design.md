# Status Command & Real-Time Skill Tracking Design

**Goal:** Add a `/status` slash command showing session state, and improve dashboard skill tracking with real-time hook events.

## Feature 1: Shared State File & Hook Changes

Both features share a data pipeline. The `post-tool-use.sh` hook is extended to:

1. **Detect Skill tool calls** — when `tool_name` is `"Skill"`, extract the skill name from `tool_input` (e.g. `"superpowers:brainstorming"` → `"brainstorming"`).

2. **Write to `/tmp/hyperpow-state.json`** containing:
   ```json
   {
     "skills": [
       {"name": "brainstorming", "invokedAt": "2026-02-14T10:30:00Z"}
     ],
     "pipelineStage": "brainstorming",
     "toolCallCount": 42,
     "agentCount": 3
   }
   ```
   The hook appends skill entries and increments `toolCallCount` on every tool call. The `pre-tool-use.sh` hook detects `Task` tool calls to increment `agentCount`.

3. **Emit a `skill-invoked` socket event** to the dashboard:
   ```json
   {"type": "skill-invoked", "skill": "brainstorming", "timestamp": "..."}
   ```

The state file is the source of truth for `/status`. The socket event is for real-time dashboard updates.

## Feature 2: `/status` Slash Command

A markdown file at `commands/status.md` that instructs Claude to:

1. Read `/tmp/hyperpow-state.json` using the Read tool.
2. Format and display:
   ```
   Workflow Pipeline:  brainstorming ✔ → writing-plans → executing-plans → finishing
   Active Skills:      brainstorming (2m ago), writing-plans (1m ago)
   Session Stats:      47 tool calls, 3 agents
   ```

Pipeline stages to the left of the current stage are marked complete (✔), current is highlighted, right are pending.

If the state file doesn't exist: `No active session. Start working to see status.`

## Feature 3: Dashboard Integration

Handle the new `skill-invoked` socket event:

1. **Add to `HookEvent` union** in `src/types.ts`:
   ```typescript
   | { type: "skill-invoked"; skill: string; timestamp: string }
   ```

2. **Handle in `store.ts` `handleHookEvent`** — parse skill name, update pipeline stage, add to `activeSkills`. Deduplicate by checking if skill already present.

3. **No new components** — existing `skill-pipeline.tsx` and workflow-tracker page already render pipeline and activeSkills from the store. They update faster via socket events.

Log parser path stays as fallback for catching up from logs after the fact.

## Testing

- **Hooks (bash):** Integration-tested manually (state file written, socket event emitted).
- **Dashboard store:** Unit tests for `handleHookEvent` with `skill-invoked` event — pipeline updates, activeSkills updates, deduplication.
- **Types:** TypeScript compiler catches mismatches.
- **`/status` command:** Markdown prompt, verified by invoking `/status` in a session.

## Files Changed

- `hooks/post-tool-use.sh` — detect Skill calls, write state file, emit socket event
- `hooks/pre-tool-use.sh` — detect Task calls, increment agent count in state file
- `commands/status.md` — new slash command
- `dashboard/src/types.ts` — add `skill-invoked` to HookEvent
- `dashboard/src/store.ts` — handle `skill-invoked` event with dedup
- `dashboard/src/store.test.ts` — tests for new event handling
