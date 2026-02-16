# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Hyperpow is a Claude Code plugin that provides a structured software development workflow through composable "skills". It enforces mandatory workflows (brainstorming → planning → TDD implementation → code review → branch completion) via skills that trigger automatically based on context. Based on [Superpowers](https://github.com/obra/superpowers) by Jesse Vincent.

## Repository Structure

- **skills/** — SKILL.md files defining workflow behaviors (TDD, debugging, brainstorming, etc.). Each skill is a markdown file with YAML frontmatter. Skills are loaded via the `Skill` tool at runtime — never read them with the `Read` tool.
- **hooks/** — Claude Code lifecycle hooks (session-start, pre/post-tool-use, stop). Shell scripts that emit events to the dashboard via Unix socket at `/tmp/hyperpow-dash.sock`.
- **commands/** — Slash commands (`/brainstorm`, `/write-plan`, `/execute-plan`) that delegate to skills.
- **agents/** — Agent definitions (code-reviewer) with system prompts for subagent dispatch.
- **dashboard/** — Terminal UI for monitoring Claude Code sessions (Ink/React, TypeScript).
- **.claude-plugin/plugin.json** — Plugin manifest (name, version, description).
- **docs/plans/** — Design documents and implementation plans (`YYYY-MM-DD-<topic>.md`).

## Dashboard Development

The dashboard is the only component with buildable code. It lives in `dashboard/`.

```bash
# Install dependencies
cd dashboard && npm install

# Run tests
cd dashboard && npm test

# Run tests in watch mode
cd dashboard && npm run test:watch

# Run the dashboard
cd dashboard && npm run dev
```

**Tech stack:** TypeScript, React 18, [Ink](https://github.com/vadimdemedes/ink) (terminal UI), Vitest, Chokidar (file watching).

**Architecture:**
- `src/store.ts` — Centralized state management (functional, immutable updates, listener-based reactivity). All state flows through `createStore()`.
- `src/server.ts` — Unix socket server receiving `HookEvent`s from hook scripts.
- `src/log-parser.ts` — Parses Claude Code JSONL conversation logs into `LogMessage` objects.
- `src/types.ts` — All shared TypeScript types (`HookEvent`, `LogMessage`, `Agent`, `DashboardState`, etc.).
- `src/app.tsx` — Root component with keyboard navigation (q=quit, 1/2 or arrows=switch tabs, up/down=select agent).
- `src/pages/` — Two pages: `agent-monitor` (tracks agents/tool calls) and `workflow-tracker` (skill pipeline + plan tasks).
- `src/components/` — Reusable UI components (tab-bar, agent-list, conversation-detail, skill-pipeline, plan-tasks).
- `bin/hyperpow-dash.ts` — CLI entry point; starts socket server, tails JSONL logs, renders Ink app.

**Testing pattern:** Each source file has a co-located `.test.ts(x)` file. Tests use `ink-testing-library` for component rendering and Vitest for assertions.

## Key Conventions

- **Skills are markdown, not code.** They define processes, not implementations. Edit them as documentation.
- **Hooks are bash scripts** that parse JSON from stdin (hook input) and communicate with the dashboard via `nc -U` to the Unix socket.
- **Design docs go in `docs/plans/`** with naming pattern `YYYY-MM-DD-<topic>-design.md` or `YYYY-MM-DD-<topic>-implementation.md`.
- **The plugin manifest** at `.claude-plugin/plugin.json` must stay valid JSON with name, description, and version fields.
