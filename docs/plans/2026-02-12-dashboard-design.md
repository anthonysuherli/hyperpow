# Hyperpow Dashboard Design

## Overview

**hyperpow-dash** is a terminal UI dashboard that monitors Claude Code sessions in real time. It runs as a standalone CLI tool (`npx hyperpow-dash`) in a separate terminal window.

## Architecture

### Data Sources

**Path 1 — Hook events (real-time):** Claude Code hooks emit structured JSON events to a Unix domain socket at `/tmp/hyperpow-dash.sock`. Events: skill invoked, tool called, agent dispatched/completed, task status changed. Hooks are fire-and-forget — zero latency impact on Claude Code.

**Path 2 — Log parsing (conversation state):** The dashboard tails the active JSONL conversation log in `~/.claude/projects/`. Provides full message history, file reads, token counts. Uses `chokidar` file watcher for incremental parsing.

### Tech Stack

- **Ink** (React for terminals) — component-based terminal UI with flexbox layout
- **TypeScript** — type safety for event schemas
- **Node.js** — `net` module for Unix socket server, `chokidar` for file watching
- No external database — everything in-memory, ephemeral per session

## UI Layout

### Navigation

Tab bar always visible at top of screen. Press `1`/`2` or `←`/`→` to switch pages. Active tab highlighted.

### Page 1: Agent Monitor (Split Layout)

**Left panel — Agent Activity:**
- Live list of all agents (main session + subagents)
- Each entry: name/ID, status dot (green=active, yellow=waiting, gray=completed), current action, duration
- Sorted by status (active first)
- Completed agents collapse after 30 seconds
- Arrow keys to select agent; selection updates right panel

**Right panel — Conversation Detail:**
- Messages: scrollable human/assistant/tool messages, most recent at bottom
- Context reads: files read, with line ranges (e.g. `src/auth.ts (1-45)`)
- Tool calls: recent invocations with status and one-line summary
- Token usage: input/output counts
- Defaults to main session if no agent selected

**Keybindings:** `↑↓` select agent, `Enter` pin selection, `q` quit

### Page 2: Workflow Tracker

**Top section — Skill Pipeline:**
- Horizontal pipeline: `[Brainstorming] → [Writing Plans] → [Executing Plans] → [Finishing Branch]`
- Active skill highlighted (bold + color), completed stages show checkmark, future stages dimmed
- One-line status below showing current step within active skill
- Supporting skills (TDD, debugging, review) appear as secondary row

**Bottom section — Plan Task Progress:**

| # | Task | Status | Agent | Review |
|---|------|--------|-------|--------|
| 1 | Hook installer | ✅ Done | — | ✅ Approved |
| 2 | Recovery modes | 🔄 In Progress | Implementer | ⏳ Pending |
| 3 | CLI interface | ⏸ Pending | — | — |

- Detects plan file from `docs/plans/*.md` reads in conversation log
- Parses markdown task structure
- Updates from TodoWrite/TaskUpdate tool calls
- Color-coded rows by status

## Hook Integration

### New hooks in `hooks.json`

- **SessionStart** — `{type: "session-start", timestamp, projectDir}`
- **PreToolUse** — `{type: "tool-call", tool, status: "started", agentId}`
- **PostToolUse** — `{type: "tool-result", tool, status: "success"|"error", agentId, summary}`
- **Stop** — `{type: "session-end", timestamp}`

Each hook is a bash script writing a JSON line to the Unix socket via `nc`/`socat`. Silent failure if dashboard not running.

### Detection Logic

- **Agent detection:** `Task` tool calls create new agent entries; Task tool results mark completion
- **Skill detection:** `Skill` tool invocations map to pipeline stages
- **Plan detection:** File reads targeting `docs/plans/*.md` trigger markdown parsing

### Failure mode

Socket unavailable → hooks fail silently. Log file not found → "Waiting for session..." message. No crashes.

## Project Structure

```
hyperpow/
├── .claude-plugin/
├── hooks/
│   ├── hooks.json           # updated with new hook entries
│   ├── session-start.sh     # existing
│   ├── pre-tool-use.sh      # NEW
│   ├── post-tool-use.sh     # NEW
│   └── stop.sh              # NEW
├── dashboard/
│   ├── package.json
│   ├── tsconfig.json
│   ├── bin/
│   │   └── hyperpow-dash.ts
│   ├── src/
│   │   ├── app.tsx
│   │   ├── server.ts
│   │   ├── log-parser.ts
│   │   ├── store.ts
│   │   ├── pages/
│   │   │   ├── agent-monitor.tsx
│   │   │   └── workflow-tracker.tsx
│   │   ├── components/
│   │   │   ├── tab-bar.tsx
│   │   │   ├── agent-list.tsx
│   │   │   ├── conversation-detail.tsx
│   │   │   ├── skill-pipeline.tsx
│   │   │   └── plan-tasks.tsx
│   │   └── types.ts
│   └── README.md
├── skills/
├── agents/
├── commands/
├── docs/plans/
├── LICENSE
└── README.md
```

### Dependencies

- `ink` — terminal UI framework
- `react` — component model
- `chokidar` — file watching
- `typescript` — type safety
- `tsx` — run TypeScript directly

### CLI

`bin` entry in `package.json` enables `npx hyperpow-dash`. Starts socket server, finds active conversation log, renders UI.
