# Hyperpow Dashboard Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a terminal UI dashboard (`hyperpow-dash`) that monitors Claude Code sessions in real time via hook events and JSONL log parsing.

**Architecture:** Ink (React for terminals) renders a two-page tabbed UI. A Unix socket server receives hook events for real-time updates. A file watcher tails JSONL conversation logs for full conversation state. An in-memory store holds all state and triggers React re-renders.

**Tech Stack:** TypeScript, Ink 5, React 18, @inkjs/ui, chokidar, vitest, ink-testing-library

---

### Task 1: Project Scaffolding

**Files:**
- Create: `dashboard/package.json`
- Create: `dashboard/tsconfig.json`

**Step 1: Create package.json**

```json
{
  "name": "hyperpow-dash",
  "version": "0.1.0",
  "description": "Terminal UI dashboard for monitoring Claude Code sessions",
  "type": "module",
  "bin": {
    "hyperpow-dash": "./bin/hyperpow-dash.ts"
  },
  "scripts": {
    "dev": "tsx bin/hyperpow-dash.ts",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@inkjs/ui": "^2.0.0",
    "chokidar": "^4.0.0",
    "ink": "^5.1.0",
    "react": "^18.3.1"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "ink-testing-library": "^4.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

**Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": ".",
    "declaration": true,
    "sourceMap": true
  },
  "include": ["src/**/*", "bin/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 3: Install dependencies**

Run: `cd dashboard && npm install`
Expected: node_modules created, no errors

**Step 4: Verify TypeScript compiles**

Run: `cd dashboard && npx tsc --noEmit --pretty 2>&1 || echo "Expected: no source files yet"`
Expected: No errors (no source files yet is fine)

**Step 5: Commit**

```bash
git add dashboard/package.json dashboard/tsconfig.json dashboard/package-lock.json
git commit -m "feat(dashboard): scaffold project with ink, react, vitest"
```

---

### Task 2: Event Types and State Types

**Files:**
- Create: `dashboard/src/types.ts`

**Step 1: Create type definitions**

```typescript
// Event types received from hooks via Unix socket
export type HookEvent =
  | { type: "session-start"; timestamp: string; projectDir: string }
  | { type: "tool-call"; tool: string; status: "started"; agentId?: string; toolUseId: string }
  | { type: "tool-result"; tool: string; status: "success" | "error"; agentId?: string; toolUseId: string; summary: string }
  | { type: "session-end"; timestamp: string };

// Parsed from JSONL conversation logs
export interface LogMessage {
  uuid: string;
  timestamp: string;
  type: "user" | "assistant" | "progress";
  role?: "user" | "assistant";
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolResult?: string;
  isError?: boolean;
  text?: string;
  tokenUsage?: TokenUsage;
  sessionId?: string;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

// Agent tracking
export type AgentStatus = "active" | "waiting" | "completed";

export interface Agent {
  id: string;
  name: string;
  status: AgentStatus;
  currentAction: string;
  startedAt: number;
  completedAt?: number;
  toolCalls: ToolCall[];
  contextReads: ContextRead[];
  messages: LogMessage[];
  tokenUsage: TokenUsage;
}

export interface ToolCall {
  id: string;
  tool: string;
  status: "pending" | "success" | "error";
  summary: string;
  timestamp: number;
}

export interface ContextRead {
  filePath: string;
  lineRange?: string;
  timestamp: number;
}

// Workflow tracking
export type SkillStage = "brainstorming" | "writing-plans" | "executing-plans" | "finishing-branch";
export type SkillStatus = "inactive" | "active" | "completed";

export interface SkillState {
  stage: SkillStage;
  status: SkillStatus;
  currentStep?: string;
}

export type TaskStatus = "pending" | "in-progress" | "done" | "blocked";
export type ReviewStatus = "none" | "spec-review" | "quality-review" | "approved";

export interface PlanTask {
  number: number;
  name: string;
  status: TaskStatus;
  agent?: string;
  review: ReviewStatus;
}

export interface ActiveSkill {
  name: string;
  startedAt: number;
}

// Top-level dashboard state
export interface DashboardState {
  agents: Agent[];
  selectedAgentId: string | null;
  activePage: "agent-monitor" | "workflow-tracker";
  pipeline: SkillState[];
  activeSkills: ActiveSkill[];
  planTasks: PlanTask[];
  sessionActive: boolean;
  projectDir: string | null;
}
```

**Step 2: Verify types compile**

Run: `cd dashboard && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add dashboard/src/types.ts
git commit -m "feat(dashboard): add event and state type definitions"
```

---

### Task 3: In-Memory Store

**Files:**
- Create: `dashboard/src/store.ts`
- Create: `dashboard/src/store.test.ts`

**Step 1: Write the failing tests**

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { createStore } from "./store.js";

describe("createStore", () => {
  let store: ReturnType<typeof createStore>;

  beforeEach(() => {
    store = createStore();
  });

  it("initializes with default state", () => {
    const state = store.getState();
    expect(state.agents).toEqual([]);
    expect(state.selectedAgentId).toBeNull();
    expect(state.activePage).toBe("agent-monitor");
    expect(state.sessionActive).toBe(false);
    expect(state.pipeline).toHaveLength(4);
    expect(state.planTasks).toEqual([]);
  });

  it("handles session-start event", () => {
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test/project",
    });
    const state = store.getState();
    expect(state.sessionActive).toBe(true);
    expect(state.projectDir).toBe("/test/project");
  });

  it("handles session-end event", () => {
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test",
    });
    store.handleHookEvent({
      type: "session-end",
      timestamp: "2026-01-01T00:01:00Z",
    });
    expect(store.getState().sessionActive).toBe(false);
  });

  it("tracks tool calls from hook events", () => {
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test",
    });
    store.handleHookEvent({
      type: "tool-call",
      tool: "Read",
      status: "started",
      toolUseId: "tool-1",
    });
    // Main agent should be created with active status
    const state = store.getState();
    expect(state.agents).toHaveLength(1);
    expect(state.agents[0]!.name).toBe("Main");
    expect(state.agents[0]!.toolCalls).toHaveLength(1);
    expect(state.agents[0]!.toolCalls[0]!.status).toBe("pending");
  });

  it("updates tool call status on tool-result", () => {
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test",
    });
    store.handleHookEvent({
      type: "tool-call",
      tool: "Read",
      status: "started",
      toolUseId: "tool-1",
    });
    store.handleHookEvent({
      type: "tool-result",
      tool: "Read",
      status: "success",
      toolUseId: "tool-1",
      summary: "Read 50 lines",
    });
    const state = store.getState();
    expect(state.agents[0]!.toolCalls[0]!.status).toBe("success");
    expect(state.agents[0]!.toolCalls[0]!.summary).toBe("Read 50 lines");
  });

  it("creates sub-agent when Task tool is called", () => {
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test",
    });
    store.handleLogMessage({
      uuid: "msg-1",
      timestamp: "2026-01-01T00:00:01Z",
      type: "assistant",
      toolName: "Task",
      toolInput: { description: "Implement auth", subagent_type: "general-purpose", prompt: "..." },
    });
    const state = store.getState();
    expect(state.agents).toHaveLength(2);
    expect(state.agents[1]!.name).toBe("Implement auth");
    expect(state.agents[1]!.status).toBe("active");
  });

  it("detects skill invocations from log messages", () => {
    store.handleLogMessage({
      uuid: "msg-1",
      timestamp: "2026-01-01T00:00:01Z",
      type: "assistant",
      toolName: "Skill",
      toolInput: { skill: "superpowers:brainstorming" },
    });
    const state = store.getState();
    expect(state.pipeline[0]!.status).toBe("active");
    expect(state.activeSkills).toHaveLength(1);
    expect(state.activeSkills[0]!.name).toBe("brainstorming");
  });

  it("navigates pages", () => {
    store.setActivePage("workflow-tracker");
    expect(store.getState().activePage).toBe("workflow-tracker");
    store.setActivePage("agent-monitor");
    expect(store.getState().activePage).toBe("agent-monitor");
  });

  it("selects agents", () => {
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test",
    });
    store.handleHookEvent({
      type: "tool-call",
      tool: "Read",
      status: "started",
      toolUseId: "tool-1",
    });
    const agentId = store.getState().agents[0]!.id;
    store.selectAgent(agentId);
    expect(store.getState().selectedAgentId).toBe(agentId);
  });

  it("notifies subscribers on state change", () => {
    let notified = false;
    store.subscribe(() => {
      notified = true;
    });
    store.handleHookEvent({
      type: "session-start",
      timestamp: "2026-01-01T00:00:00Z",
      projectDir: "/test",
    });
    expect(notified).toBe(true);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: FAIL - Cannot find module './store.js'

**Step 3: Write minimal store implementation**

```typescript
import type {
  DashboardState,
  HookEvent,
  LogMessage,
  Agent,
  SkillState,
  SkillStage,
  ActiveSkill,
  TokenUsage,
} from "./types.js";

type Listener = () => void;

const PIPELINE_STAGES: SkillStage[] = [
  "brainstorming",
  "writing-plans",
  "executing-plans",
  "finishing-branch",
];

const SKILL_TO_STAGE: Record<string, SkillStage> = {
  brainstorming: "brainstorming",
  "writing-plans": "writing-plans",
  "executing-plans": "executing-plans",
  "finishing-a-development-branch": "finishing-branch",
  "subagent-driven-development": "executing-plans",
};

function emptyTokenUsage(): TokenUsage {
  return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 };
}

function createMainAgent(): Agent {
  return {
    id: "main",
    name: "Main",
    status: "active",
    currentAction: "",
    startedAt: Date.now(),
    toolCalls: [],
    contextReads: [],
    messages: [],
    tokenUsage: emptyTokenUsage(),
  };
}

export function createStore() {
  let state: DashboardState = {
    agents: [],
    selectedAgentId: null,
    activePage: "agent-monitor",
    pipeline: PIPELINE_STAGES.map((stage) => ({
      stage,
      status: "inactive" as const,
    })),
    activeSkills: [],
    planTasks: [],
    sessionActive: false,
    projectDir: null,
  };

  const listeners: Set<Listener> = new Set();

  function notify() {
    for (const listener of listeners) {
      listener();
    }
  }

  function getOrCreateMainAgent(): Agent {
    let main = state.agents.find((a) => a.id === "main");
    if (!main) {
      main = createMainAgent();
      state.agents = [...state.agents, main];
    }
    return main;
  }

  function updateAgent(id: string, update: Partial<Agent>) {
    state.agents = state.agents.map((a) =>
      a.id === id ? { ...a, ...update } : a,
    );
  }

  return {
    getState(): DashboardState {
      return state;
    },

    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    handleHookEvent(event: HookEvent) {
      switch (event.type) {
        case "session-start":
          state = {
            ...state,
            sessionActive: true,
            projectDir: event.projectDir,
          };
          break;

        case "session-end":
          state = { ...state, sessionActive: false };
          break;

        case "tool-call": {
          const agent = getOrCreateMainAgent();
          const toolCall = {
            id: event.toolUseId,
            tool: event.tool,
            status: "pending" as const,
            summary: "",
            timestamp: Date.now(),
          };
          updateAgent(agent.id, {
            status: "active",
            currentAction: `${event.tool}`,
            toolCalls: [...agent.toolCalls, toolCall],
          });
          break;
        }

        case "tool-result": {
          const agent = state.agents.find((a) =>
            a.toolCalls.some((tc) => tc.id === event.toolUseId),
          );
          if (agent) {
            const updatedToolCalls = agent.toolCalls.map((tc) =>
              tc.id === event.toolUseId
                ? { ...tc, status: event.status, summary: event.summary }
                : tc,
            );
            updateAgent(agent.id, { toolCalls: updatedToolCalls });
          }
          break;
        }
      }
      notify();
    },

    handleLogMessage(msg: LogMessage) {
      // Detect Task tool calls -> create sub-agent
      if (msg.toolName === "Task" && msg.toolInput) {
        const input = msg.toolInput as { description?: string; subagent_type?: string };
        const name = input.description || "Subagent";
        const newAgent: Agent = {
          id: msg.uuid,
          name,
          status: "active",
          currentAction: "Starting...",
          startedAt: Date.now(),
          toolCalls: [],
          contextReads: [],
          messages: [],
          tokenUsage: emptyTokenUsage(),
        };
        state = { ...state, agents: [...state.agents, newAgent] };
      }

      // Detect Skill invocations -> update pipeline
      if (msg.toolName === "Skill" && msg.toolInput) {
        const input = msg.toolInput as { skill?: string };
        const skillRef = input.skill || "";
        // Extract skill name from "superpowers:brainstorming" or "hyperpow:brainstorming"
        const skillName = skillRef.includes(":") ? skillRef.split(":")[1]! : skillRef;
        const stage = SKILL_TO_STAGE[skillName];

        if (stage) {
          state = {
            ...state,
            pipeline: state.pipeline.map((s) =>
              s.stage === stage ? { ...s, status: "active" as const } : s,
            ),
          };
        }

        const activeSkill: ActiveSkill = {
          name: skillName,
          startedAt: Date.now(),
        };
        state = {
          ...state,
          activeSkills: [...state.activeSkills, activeSkill],
        };
      }

      // Detect Read tool calls -> track context reads
      if (msg.toolName === "Read" && msg.toolInput) {
        const input = msg.toolInput as { file_path?: string; offset?: number; limit?: number };
        if (input.file_path) {
          const mainAgent = state.agents.find((a) => a.id === "main");
          if (mainAgent) {
            const lineRange =
              input.offset && input.limit
                ? `${input.offset}-${input.offset + input.limit}`
                : undefined;
            const read = { filePath: input.file_path, lineRange, timestamp: Date.now() };
            updateAgent("main", {
              contextReads: [...mainAgent.contextReads, read],
            });
          }
        }
      }

      notify();
    },

    setActivePage(page: DashboardState["activePage"]) {
      state = { ...state, activePage: page };
      notify();
    },

    selectAgent(id: string | null) {
      state = { ...state, selectedAgentId: id };
      notify();
    },
  };
}

export type Store = ReturnType<typeof createStore>;
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/store.test.ts`
Expected: All 9 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/store.ts dashboard/src/store.test.ts
git commit -m "feat(dashboard): add in-memory store with event handling"
```

---

### Task 4: JSONL Log Parser

**Files:**
- Create: `dashboard/src/log-parser.ts`
- Create: `dashboard/src/log-parser.test.ts`

**Step 1: Write the failing tests**

```typescript
import { describe, it, expect } from "vitest";
import { parseLogLine, findActiveLogFile } from "./log-parser.js";

describe("parseLogLine", () => {
  it("parses a user text message", () => {
    const line = JSON.stringify({
      type: "user",
      uuid: "msg-1",
      timestamp: "2026-01-01T00:00:00Z",
      sessionId: "session-1",
      message: {
        role: "user",
        content: "Hello world",
      },
    });
    const result = parseLogLine(line);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("user");
    expect(result!.text).toBe("Hello world");
    expect(result!.uuid).toBe("msg-1");
  });

  it("parses a user message with array content", () => {
    const line = JSON.stringify({
      type: "user",
      uuid: "msg-2",
      timestamp: "2026-01-01T00:00:00Z",
      message: {
        role: "user",
        content: [{ type: "text", text: "Hello array" }],
      },
    });
    const result = parseLogLine(line);
    expect(result).not.toBeNull();
    expect(result!.text).toBe("Hello array");
  });

  it("parses an assistant tool_use message", () => {
    const line = JSON.stringify({
      type: "assistant",
      uuid: "msg-3",
      timestamp: "2026-01-01T00:00:01Z",
      message: {
        role: "assistant",
        content: [
          {
            type: "tool_use",
            id: "tool-1",
            name: "Read",
            input: { file_path: "/src/main.ts" },
          },
        ],
        usage: {
          input_tokens: 100,
          output_tokens: 50,
          cache_read_input_tokens: 200,
          cache_creation_input_tokens: 10,
        },
      },
    });
    const result = parseLogLine(line);
    expect(result).not.toBeNull();
    expect(result!.toolName).toBe("Read");
    expect(result!.toolInput).toEqual({ file_path: "/src/main.ts" });
    expect(result!.tokenUsage).toEqual({
      inputTokens: 100,
      outputTokens: 50,
      cacheReadTokens: 200,
      cacheCreationTokens: 10,
    });
  });

  it("parses a tool_result message", () => {
    const line = JSON.stringify({
      type: "user",
      uuid: "msg-4",
      timestamp: "2026-01-01T00:00:02Z",
      message: {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: "tool-1",
            content: "file contents here",
            is_error: false,
          },
        ],
      },
    });
    const result = parseLogLine(line);
    expect(result).not.toBeNull();
    expect(result!.toolResult).toBe("file contents here");
    expect(result!.isError).toBe(false);
  });

  it("returns null for progress messages", () => {
    const line = JSON.stringify({
      type: "progress",
      uuid: "msg-5",
      timestamp: "2026-01-01T00:00:00Z",
      data: { type: "hook_progress" },
    });
    const result = parseLogLine(line);
    expect(result).toBeNull();
  });

  it("returns null for invalid JSON", () => {
    const result = parseLogLine("not json");
    expect(result).toBeNull();
  });

  it("returns null for file-history-snapshot", () => {
    const line = JSON.stringify({
      type: "file-history-snapshot",
      messageId: "msg-1",
      snapshot: {},
    });
    const result = parseLogLine(line);
    expect(result).toBeNull();
  });
});

describe("findActiveLogFile", () => {
  it("returns null for non-existent directory", () => {
    const result = findActiveLogFile("/nonexistent/path");
    expect(result).toBeNull();
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/log-parser.test.ts`
Expected: FAIL - Cannot find module './log-parser.js'

**Step 3: Write minimal implementation**

```typescript
import * as fs from "node:fs";
import * as path from "node:path";
import type { LogMessage, TokenUsage } from "./types.js";

export function parseLogLine(line: string): LogMessage | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }

  const entryType = parsed.type as string;

  // Skip non-message types
  if (
    entryType === "progress" ||
    entryType === "file-history-snapshot" ||
    !parsed.message
  ) {
    return null;
  }

  const message = parsed.message as Record<string, unknown>;
  const uuid = parsed.uuid as string;
  const timestamp = parsed.timestamp as string;
  const sessionId = (parsed.sessionId as string) || undefined;
  const role = message.role as "user" | "assistant" | undefined;

  const result: LogMessage = {
    uuid,
    timestamp,
    type: entryType as "user" | "assistant",
    role,
    sessionId,
  };

  // Parse content
  const content = message.content;

  if (typeof content === "string") {
    result.text = content;
  } else if (Array.isArray(content)) {
    for (const block of content) {
      const b = block as Record<string, unknown>;
      if (b.type === "text") {
        result.text = b.text as string;
      } else if (b.type === "tool_use") {
        result.toolName = b.name as string;
        result.toolInput = b.input as Record<string, unknown>;
      } else if (b.type === "tool_result") {
        const resultContent = b.content;
        result.toolResult =
          typeof resultContent === "string"
            ? resultContent
            : JSON.stringify(resultContent);
        result.isError = (b.is_error as boolean) || false;
      }
    }
  }

  // Parse token usage from assistant messages
  const usage = message.usage as Record<string, unknown> | undefined;
  if (usage) {
    result.tokenUsage = {
      inputTokens: (usage.input_tokens as number) || 0,
      outputTokens: (usage.output_tokens as number) || 0,
      cacheReadTokens: (usage.cache_read_input_tokens as number) || 0,
      cacheCreationTokens: (usage.cache_creation_input_tokens as number) || 0,
    };
  }

  return result;
}

export function findActiveLogFile(projectLogDir: string): string | null {
  if (!fs.existsSync(projectLogDir)) {
    return null;
  }

  const files = fs.readdirSync(projectLogDir).filter((f) => f.endsWith(".jsonl"));

  if (files.length === 0) {
    return null;
  }

  // Return most recently modified
  let newest: { name: string; mtime: number } | null = null;
  for (const file of files) {
    const fullPath = path.join(projectLogDir, file);
    const stat = fs.statSync(fullPath);
    if (!newest || stat.mtimeMs > newest.mtime) {
      newest = { name: fullPath, mtime: stat.mtimeMs };
    }
  }

  return newest?.name ?? null;
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/log-parser.test.ts`
Expected: All 7 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/log-parser.ts dashboard/src/log-parser.test.ts
git commit -m "feat(dashboard): add JSONL log parser"
```

---

### Task 5: Unix Socket Server

**Files:**
- Create: `dashboard/src/server.ts`
- Create: `dashboard/src/server.test.ts`

**Step 1: Write the failing tests**

```typescript
import { describe, it, expect, afterEach } from "vitest";
import * as net from "node:net";
import * as fs from "node:fs";
import { createEventServer, SOCKET_PATH } from "./server.js";

const TEST_SOCKET = "/tmp/hyperpow-dash-test.sock";

describe("createEventServer", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (cleanup) await cleanup();
    cleanup = undefined;
    try {
      fs.unlinkSync(TEST_SOCKET);
    } catch {}
  });

  it("starts listening on socket path", async () => {
    const events: unknown[] = [];
    const server = createEventServer(TEST_SOCKET, (event) => {
      events.push(event);
    });
    cleanup = server.close;
    await server.listen();

    expect(fs.existsSync(TEST_SOCKET)).toBe(true);
  });

  it("receives and parses JSON events", async () => {
    const events: unknown[] = [];
    const server = createEventServer(TEST_SOCKET, (event) => {
      events.push(event);
    });
    cleanup = server.close;
    await server.listen();

    // Send event via client connection
    await new Promise<void>((resolve, reject) => {
      const client = net.createConnection(TEST_SOCKET, () => {
        client.write(
          JSON.stringify({ type: "session-start", timestamp: "2026-01-01T00:00:00Z", projectDir: "/test" }) + "\n",
        );
        client.end();
        // Give server time to process
        setTimeout(() => {
          resolve();
        }, 50);
      });
      client.on("error", reject);
    });

    expect(events).toHaveLength(1);
    expect((events[0] as { type: string }).type).toBe("session-start");
  });

  it("handles invalid JSON gracefully", async () => {
    const events: unknown[] = [];
    const server = createEventServer(TEST_SOCKET, (event) => {
      events.push(event);
    });
    cleanup = server.close;
    await server.listen();

    await new Promise<void>((resolve, reject) => {
      const client = net.createConnection(TEST_SOCKET, () => {
        client.write("not json\n");
        client.end();
        setTimeout(resolve, 50);
      });
      client.on("error", reject);
    });

    expect(events).toHaveLength(0);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/server.test.ts`
Expected: FAIL - Cannot find module './server.js'

**Step 3: Write minimal implementation**

```typescript
import * as net from "node:net";
import * as fs from "node:fs";
import type { HookEvent } from "./types.js";

export const SOCKET_PATH = "/tmp/hyperpow-dash.sock";

export function createEventServer(
  socketPath: string,
  onEvent: (event: HookEvent) => void,
) {
  const server = net.createServer((socket) => {
    let buffer = "";

    socket.on("data", (data) => {
      buffer += data.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const event = JSON.parse(line) as HookEvent;
          onEvent(event);
        } catch {
          // Ignore invalid JSON
        }
      }
    });

    socket.on("error", () => {
      // Ignore client errors
    });
  });

  return {
    async listen(): Promise<void> {
      // Remove stale socket file
      try {
        fs.unlinkSync(socketPath);
      } catch {
        // Doesn't exist, fine
      }

      return new Promise((resolve, reject) => {
        server.listen(socketPath, () => {
          resolve();
        });
        server.on("error", reject);
      });
    },

    async close(): Promise<void> {
      return new Promise((resolve) => {
        server.close(() => {
          try {
            fs.unlinkSync(socketPath);
          } catch {}
          resolve();
        });
      });
    },
  };
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/server.test.ts`
Expected: All 3 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/server.ts dashboard/src/server.test.ts
git commit -m "feat(dashboard): add Unix socket event server"
```

---

### Task 6: React Hook for Store

**Files:**
- Create: `dashboard/src/use-store.ts`

**Step 1: Create the hook**

```typescript
import { useSyncExternalStore } from "react";
import type { Store } from "./store.js";
import type { DashboardState } from "./types.js";

export function useStore(store: Store): DashboardState {
  return useSyncExternalStore(
    store.subscribe,
    store.getState,
  );
}
```

**Step 2: Verify it compiles**

Run: `cd dashboard && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add dashboard/src/use-store.ts
git commit -m "feat(dashboard): add useStore React hook"
```

---

### Task 7: Tab Bar Component

**Files:**
- Create: `dashboard/src/components/tab-bar.tsx`
- Create: `dashboard/src/components/tab-bar.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { TabBar } from "./tab-bar.js";

describe("TabBar", () => {
  it("renders both tab labels", () => {
    const { lastFrame } = render(
      <TabBar activePage="agent-monitor" onSwitch={() => {}} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Agent Monitor");
    expect(frame).toContain("Workflow Tracker");
  });

  it("highlights the active tab", () => {
    const { lastFrame } = render(
      <TabBar activePage="workflow-tracker" onSwitch={() => {}} />,
    );
    // Active tab should appear (we can't test color in text, but can test it renders)
    expect(lastFrame()!).toContain("Workflow Tracker");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/components/tab-bar.test.tsx`
Expected: FAIL - Cannot find module './tab-bar.js'

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box, Text } from "ink";
import type { DashboardState } from "../types.js";

interface TabBarProps {
  activePage: DashboardState["activePage"];
  onSwitch: (page: DashboardState["activePage"]) => void;
}

const TABS: { key: DashboardState["activePage"]; label: string; shortcut: string }[] = [
  { key: "agent-monitor", label: "Agent Monitor", shortcut: "1" },
  { key: "workflow-tracker", label: "Workflow Tracker", shortcut: "2" },
];

export function TabBar({ activePage, onSwitch }: TabBarProps) {
  return (
    <Box borderStyle="single" borderBottom={true} paddingX={1}>
      {TABS.map((tab, i) => {
        const isActive = tab.key === activePage;
        return (
          <Box key={tab.key} marginRight={2}>
            <Text
              bold={isActive}
              color={isActive ? "cyan" : "gray"}
            >
              [{tab.shortcut}] {tab.label}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/components/tab-bar.test.tsx`
Expected: All 2 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/components/tab-bar.tsx dashboard/src/components/tab-bar.test.tsx
git commit -m "feat(dashboard): add TabBar component"
```

---

### Task 8: Agent List Component

**Files:**
- Create: `dashboard/src/components/agent-list.tsx`
- Create: `dashboard/src/components/agent-list.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { AgentList } from "./agent-list.js";
import type { Agent } from "../types.js";

const mockAgent = (overrides: Partial<Agent> = {}): Agent => ({
  id: "test-1",
  name: "Main",
  status: "active",
  currentAction: "Reading file",
  startedAt: Date.now(),
  toolCalls: [],
  contextReads: [],
  messages: [],
  tokenUsage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 },
  ...overrides,
});

describe("AgentList", () => {
  it("renders agent names", () => {
    const agents = [mockAgent(), mockAgent({ id: "test-2", name: "Implementer" })];
    const { lastFrame } = render(
      <AgentList agents={agents} selectedId={null} onSelect={() => {}} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Main");
    expect(frame).toContain("Implementer");
  });

  it("shows current action", () => {
    const agents = [mockAgent({ currentAction: "Running npm test" })];
    const { lastFrame } = render(
      <AgentList agents={agents} selectedId={null} onSelect={() => {}} />,
    );
    expect(lastFrame()!).toContain("Running npm test");
  });

  it("shows waiting message when no agents", () => {
    const { lastFrame } = render(
      <AgentList agents={[]} selectedId={null} onSelect={() => {}} />,
    );
    expect(lastFrame()!).toContain("Waiting");
  });

  it("highlights selected agent", () => {
    const agents = [mockAgent()];
    const { lastFrame } = render(
      <AgentList agents={agents} selectedId="test-1" onSelect={() => {}} />,
    );
    // Selected agent should render with indicator
    expect(lastFrame()!).toContain("Main");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/components/agent-list.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box, Text } from "ink";
import type { Agent } from "../types.js";

interface AgentListProps {
  agents: Agent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const STATUS_ICONS: Record<Agent["status"], { icon: string; color: string }> = {
  active: { icon: "●", color: "green" },
  waiting: { icon: "●", color: "yellow" },
  completed: { icon: "●", color: "gray" },
};

function formatDuration(startedAt: number, completedAt?: number): string {
  const elapsed = (completedAt || Date.now()) - startedAt;
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}m${secs}s`;
}

export function AgentList({ agents, selectedId, onSelect }: AgentListProps) {
  if (agents.length === 0) {
    return (
      <Box padding={1}>
        <Text dimColor>Waiting for agent activity...</Text>
      </Box>
    );
  }

  // Sort: active first, then waiting, then completed
  const sorted = [...agents].sort((a, b) => {
    const order = { active: 0, waiting: 1, completed: 2 };
    return order[a.status] - order[b.status];
  });

  return (
    <Box flexDirection="column">
      <Box paddingX={1} marginBottom={1}>
        <Text bold>Agents</Text>
      </Box>
      {sorted.map((agent) => {
        const isSelected = agent.id === selectedId;
        const { icon, color } = STATUS_ICONS[agent.status];
        return (
          <Box key={agent.id} paddingX={1}>
            <Text color={isSelected ? "cyan" : undefined}>
              {isSelected ? "▸ " : "  "}
            </Text>
            <Text color={color}>{icon} </Text>
            <Text bold={isSelected}>{agent.name}</Text>
            <Text dimColor> {formatDuration(agent.startedAt, agent.completedAt)}</Text>
            {agent.currentAction ? (
              <Text dimColor> — {agent.currentAction}</Text>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/components/agent-list.test.tsx`
Expected: All 4 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/components/agent-list.tsx dashboard/src/components/agent-list.test.tsx
git commit -m "feat(dashboard): add AgentList component"
```

---

### Task 9: Conversation Detail Component

**Files:**
- Create: `dashboard/src/components/conversation-detail.tsx`
- Create: `dashboard/src/components/conversation-detail.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { ConversationDetail } from "./conversation-detail.js";
import type { Agent } from "../types.js";

const emptyAgent: Agent = {
  id: "test-1",
  name: "Main",
  status: "active",
  currentAction: "",
  startedAt: Date.now(),
  toolCalls: [],
  contextReads: [],
  messages: [],
  tokenUsage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 200, cacheCreationTokens: 10 },
};

describe("ConversationDetail", () => {
  it("shows placeholder when no agent selected", () => {
    const { lastFrame } = render(<ConversationDetail agent={null} />);
    expect(lastFrame()!).toContain("Select an agent");
  });

  it("shows agent name and token usage", () => {
    const { lastFrame } = render(<ConversationDetail agent={emptyAgent} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Main");
    expect(frame).toContain("100");
  });

  it("shows tool calls", () => {
    const agent: Agent = {
      ...emptyAgent,
      toolCalls: [
        { id: "t1", tool: "Read", status: "success", summary: "50 lines", timestamp: Date.now() },
        { id: "t2", tool: "Bash", status: "error", summary: "exit 1", timestamp: Date.now() },
      ],
    };
    const { lastFrame } = render(<ConversationDetail agent={agent} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Read");
    expect(frame).toContain("Bash");
  });

  it("shows context reads", () => {
    const agent: Agent = {
      ...emptyAgent,
      contextReads: [
        { filePath: "/src/main.ts", lineRange: "1-45", timestamp: Date.now() },
      ],
    };
    const { lastFrame } = render(<ConversationDetail agent={agent} />);
    expect(lastFrame()!).toContain("main.ts");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/components/conversation-detail.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box, Text } from "ink";
import type { Agent, ToolCall, ContextRead } from "../types.js";

interface ConversationDetailProps {
  agent: Agent | null;
}

const TOOL_STATUS_ICON: Record<ToolCall["status"], { icon: string; color: string }> = {
  pending: { icon: "⏳", color: "yellow" },
  success: { icon: "✓", color: "green" },
  error: { icon: "✗", color: "red" },
};

function shortenPath(filePath: string): string {
  const parts = filePath.split("/");
  return parts.length > 2 ? parts.slice(-2).join("/") : filePath;
}

export function ConversationDetail({ agent }: ConversationDetailProps) {
  if (!agent) {
    return (
      <Box padding={1}>
        <Text dimColor>Select an agent to view details</Text>
      </Box>
    );
  }

  const recentToolCalls = agent.toolCalls.slice(-10);
  const recentReads = agent.contextReads.slice(-8);

  return (
    <Box flexDirection="column" paddingX={1}>
      {/* Header */}
      <Box marginBottom={1}>
        <Text bold>{agent.name}</Text>
        <Text dimColor>
          {" "}— in: {agent.tokenUsage.inputTokens} out: {agent.tokenUsage.outputTokens}
        </Text>
      </Box>

      {/* Context Reads */}
      {recentReads.length > 0 && (
        <Box flexDirection="column" marginBottom={1}>
          <Text bold dimColor>Context Reads</Text>
          {recentReads.map((read, i) => (
            <Box key={i}>
              <Text color="blue">{shortenPath(read.filePath)}</Text>
              {read.lineRange && <Text dimColor> ({read.lineRange})</Text>}
            </Box>
          ))}
        </Box>
      )}

      {/* Tool Calls */}
      {recentToolCalls.length > 0 && (
        <Box flexDirection="column">
          <Text bold dimColor>Tool Calls</Text>
          {recentToolCalls.map((tc) => {
            const { icon, color } = TOOL_STATUS_ICON[tc.status];
            return (
              <Box key={tc.id}>
                <Text color={color}>{icon} </Text>
                <Text>{tc.tool}</Text>
                {tc.summary && <Text dimColor> — {tc.summary.slice(0, 60)}</Text>}
              </Box>
            );
          })}
        </Box>
      )}

      {recentToolCalls.length === 0 && recentReads.length === 0 && (
        <Text dimColor>No activity yet</Text>
      )}
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/components/conversation-detail.test.tsx`
Expected: All 4 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/components/conversation-detail.tsx dashboard/src/components/conversation-detail.test.tsx
git commit -m "feat(dashboard): add ConversationDetail component"
```

---

### Task 10: Skill Pipeline Component

**Files:**
- Create: `dashboard/src/components/skill-pipeline.tsx`
- Create: `dashboard/src/components/skill-pipeline.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { SkillPipeline } from "./skill-pipeline.js";
import type { SkillState, ActiveSkill } from "../types.js";

describe("SkillPipeline", () => {
  const defaultPipeline: SkillState[] = [
    { stage: "brainstorming", status: "inactive" },
    { stage: "writing-plans", status: "inactive" },
    { stage: "executing-plans", status: "inactive" },
    { stage: "finishing-branch", status: "inactive" },
  ];

  it("renders all pipeline stages", () => {
    const { lastFrame } = render(
      <SkillPipeline pipeline={defaultPipeline} activeSkills={[]} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Brainstorm");
    expect(frame).toContain("Plan");
    expect(frame).toContain("Execute");
    expect(frame).toContain("Finish");
  });

  it("shows active stage differently", () => {
    const pipeline: SkillState[] = [
      { stage: "brainstorming", status: "completed" },
      { stage: "writing-plans", status: "active" },
      { stage: "executing-plans", status: "inactive" },
      { stage: "finishing-branch", status: "inactive" },
    ];
    const { lastFrame } = render(
      <SkillPipeline pipeline={pipeline} activeSkills={[]} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Plan");
  });

  it("shows active supporting skills", () => {
    const activeSkills: ActiveSkill[] = [
      { name: "test-driven-development", startedAt: Date.now() },
    ];
    const { lastFrame } = render(
      <SkillPipeline pipeline={defaultPipeline} activeSkills={activeSkills} />,
    );
    expect(lastFrame()!).toContain("test-driven-development");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/components/skill-pipeline.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box, Text } from "ink";
import type { SkillState, SkillStage, ActiveSkill } from "../types.js";

interface SkillPipelineProps {
  pipeline: SkillState[];
  activeSkills: ActiveSkill[];
}

const STAGE_LABELS: Record<SkillStage, string> = {
  brainstorming: "Brainstorm",
  "writing-plans": "Plan",
  "executing-plans": "Execute",
  "finishing-branch": "Finish",
};

const STATUS_STYLE: Record<SkillState["status"], { color: string; prefix: string }> = {
  inactive: { color: "gray", prefix: "○" },
  active: { color: "cyan", prefix: "●" },
  completed: { color: "green", prefix: "✓" },
};

// Skills that are part of the main pipeline
const PIPELINE_SKILLS = new Set([
  "brainstorming",
  "writing-plans",
  "executing-plans",
  "finishing-a-development-branch",
  "subagent-driven-development",
]);

export function SkillPipeline({ pipeline, activeSkills }: SkillPipelineProps) {
  const supportingSkills = activeSkills.filter(
    (s) => !PIPELINE_SKILLS.has(s.name),
  );

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box marginBottom={1}>
        <Text bold>Workflow Pipeline</Text>
      </Box>

      {/* Main pipeline */}
      <Box>
        {pipeline.map((stage, i) => {
          const label = STAGE_LABELS[stage.stage];
          const style = STATUS_STYLE[stage.status];
          return (
            <Box key={stage.stage}>
              <Text color={style.color} bold={stage.status === "active"}>
                {style.prefix} {label}
              </Text>
              {i < pipeline.length - 1 && (
                <Text dimColor> → </Text>
              )}
            </Box>
          );
        })}
      </Box>

      {/* Supporting skills */}
      {supportingSkills.length > 0 && (
        <Box marginTop={1}>
          <Text dimColor>Active: </Text>
          {supportingSkills.map((skill, i) => (
            <Box key={skill.name}>
              <Text color="yellow">{skill.name}</Text>
              {i < supportingSkills.length - 1 && <Text dimColor>, </Text>}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/components/skill-pipeline.test.tsx`
Expected: All 3 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/components/skill-pipeline.tsx dashboard/src/components/skill-pipeline.test.tsx
git commit -m "feat(dashboard): add SkillPipeline component"
```

---

### Task 11: Plan Tasks Component

**Files:**
- Create: `dashboard/src/components/plan-tasks.tsx`
- Create: `dashboard/src/components/plan-tasks.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { PlanTasks } from "./plan-tasks.js";
import type { PlanTask } from "../types.js";

describe("PlanTasks", () => {
  it("shows placeholder when no tasks", () => {
    const { lastFrame } = render(<PlanTasks tasks={[]} />);
    expect(lastFrame()!).toContain("No plan");
  });

  it("renders task names and statuses", () => {
    const tasks: PlanTask[] = [
      { number: 1, name: "Setup project", status: "done", review: "approved" },
      { number: 2, name: "Add auth", status: "in-progress", agent: "Implementer", review: "none" },
      { number: 3, name: "Add tests", status: "pending", review: "none" },
    ];
    const { lastFrame } = render(<PlanTasks tasks={tasks} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Setup project");
    expect(frame).toContain("Add auth");
    expect(frame).toContain("Add tests");
    expect(frame).toContain("Implementer");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/components/plan-tasks.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box, Text } from "ink";
import type { PlanTask, TaskStatus, ReviewStatus } from "../types.js";

interface PlanTasksProps {
  tasks: PlanTask[];
}

const STATUS_DISPLAY: Record<TaskStatus, { icon: string; color: string }> = {
  pending: { icon: "⏸", color: "gray" },
  "in-progress": { icon: "🔄", color: "cyan" },
  done: { icon: "✅", color: "green" },
  blocked: { icon: "🚫", color: "red" },
};

const REVIEW_DISPLAY: Record<ReviewStatus, string> = {
  none: "—",
  "spec-review": "⏳ Spec",
  "quality-review": "⏳ Quality",
  approved: "✅ Approved",
};

export function PlanTasks({ tasks }: PlanTasksProps) {
  if (tasks.length === 0) {
    return (
      <Box padding={1}>
        <Text dimColor>No plan loaded</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box marginBottom={1}>
        <Text bold>Plan Tasks</Text>
      </Box>

      {/* Header */}
      <Box>
        <Box width={4}><Text bold dimColor>#</Text></Box>
        <Box width={30}><Text bold dimColor>Task</Text></Box>
        <Box width={14}><Text bold dimColor>Status</Text></Box>
        <Box width={16}><Text bold dimColor>Agent</Text></Box>
        <Box width={14}><Text bold dimColor>Review</Text></Box>
      </Box>

      {/* Rows */}
      {tasks.map((task) => {
        const status = STATUS_DISPLAY[task.status];
        return (
          <Box key={task.number}>
            <Box width={4}><Text dimColor>{task.number}</Text></Box>
            <Box width={30}><Text>{task.name.slice(0, 28)}</Text></Box>
            <Box width={14}><Text color={status.color}>{status.icon} {task.status}</Text></Box>
            <Box width={16}><Text dimColor>{task.agent || "—"}</Text></Box>
            <Box width={14}><Text dimColor>{REVIEW_DISPLAY[task.review]}</Text></Box>
          </Box>
        );
      })}
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/components/plan-tasks.test.tsx`
Expected: All 2 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/components/plan-tasks.tsx dashboard/src/components/plan-tasks.test.tsx
git commit -m "feat(dashboard): add PlanTasks component"
```

---

### Task 12: Agent Monitor Page

**Files:**
- Create: `dashboard/src/pages/agent-monitor.tsx`
- Create: `dashboard/src/pages/agent-monitor.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { AgentMonitorPage } from "./agent-monitor.js";
import type { Agent } from "../types.js";

const mockAgent: Agent = {
  id: "main",
  name: "Main",
  status: "active",
  currentAction: "Reading file",
  startedAt: Date.now(),
  toolCalls: [],
  contextReads: [],
  messages: [],
  tokenUsage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 },
};

describe("AgentMonitorPage", () => {
  it("renders split layout with agent list and detail", () => {
    const { lastFrame } = render(
      <AgentMonitorPage
        agents={[mockAgent]}
        selectedAgentId="main"
        onSelectAgent={() => {}}
      />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Main");
    expect(frame).toContain("Agents");
  });

  it("renders empty state", () => {
    const { lastFrame } = render(
      <AgentMonitorPage agents={[]} selectedAgentId={null} onSelectAgent={() => {}} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Waiting");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/pages/agent-monitor.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box } from "ink";
import { AgentList } from "../components/agent-list.js";
import { ConversationDetail } from "../components/conversation-detail.js";
import type { Agent } from "../types.js";

interface AgentMonitorPageProps {
  agents: Agent[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string) => void;
}

export function AgentMonitorPage({
  agents,
  selectedAgentId,
  onSelectAgent,
}: AgentMonitorPageProps) {
  const selectedAgent =
    agents.find((a) => a.id === selectedAgentId) || null;

  return (
    <Box flexGrow={1} flexDirection="row">
      {/* Left panel: Agent list */}
      <Box width="40%" borderStyle="single" flexDirection="column">
        <AgentList
          agents={agents}
          selectedId={selectedAgentId}
          onSelect={onSelectAgent}
        />
      </Box>

      {/* Right panel: Conversation detail */}
      <Box flexGrow={1} borderStyle="single" flexDirection="column">
        <ConversationDetail agent={selectedAgent} />
      </Box>
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/pages/agent-monitor.test.tsx`
Expected: All 2 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/pages/agent-monitor.tsx dashboard/src/pages/agent-monitor.test.tsx
git commit -m "feat(dashboard): add AgentMonitor page with split layout"
```

---

### Task 13: Workflow Tracker Page

**Files:**
- Create: `dashboard/src/pages/workflow-tracker.tsx`
- Create: `dashboard/src/pages/workflow-tracker.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { WorkflowTrackerPage } from "./workflow-tracker.js";
import type { SkillState, PlanTask } from "../types.js";

describe("WorkflowTrackerPage", () => {
  const pipeline: SkillState[] = [
    { stage: "brainstorming", status: "completed" },
    { stage: "writing-plans", status: "active" },
    { stage: "executing-plans", status: "inactive" },
    { stage: "finishing-branch", status: "inactive" },
  ];

  it("renders pipeline and task sections", () => {
    const tasks: PlanTask[] = [
      { number: 1, name: "Setup", status: "done", review: "approved" },
    ];
    const { lastFrame } = render(
      <WorkflowTrackerPage pipeline={pipeline} activeSkills={[]} planTasks={tasks} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Workflow Pipeline");
    expect(frame).toContain("Plan Tasks");
    expect(frame).toContain("Setup");
  });

  it("renders empty plan state", () => {
    const { lastFrame } = render(
      <WorkflowTrackerPage pipeline={pipeline} activeSkills={[]} planTasks={[]} />,
    );
    expect(lastFrame()!).toContain("No plan");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/pages/workflow-tracker.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box } from "ink";
import { SkillPipeline } from "../components/skill-pipeline.js";
import { PlanTasks } from "../components/plan-tasks.js";
import type { SkillState, ActiveSkill, PlanTask } from "../types.js";

interface WorkflowTrackerPageProps {
  pipeline: SkillState[];
  activeSkills: ActiveSkill[];
  planTasks: PlanTask[];
}

export function WorkflowTrackerPage({
  pipeline,
  activeSkills,
  planTasks,
}: WorkflowTrackerPageProps) {
  return (
    <Box flexGrow={1} flexDirection="column">
      {/* Top: Skill Pipeline */}
      <Box borderStyle="single" paddingY={1}>
        <SkillPipeline pipeline={pipeline} activeSkills={activeSkills} />
      </Box>

      {/* Bottom: Plan Tasks */}
      <Box flexGrow={1} borderStyle="single" flexDirection="column">
        <PlanTasks tasks={planTasks} />
      </Box>
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/pages/workflow-tracker.test.tsx`
Expected: All 2 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/pages/workflow-tracker.tsx dashboard/src/pages/workflow-tracker.test.tsx
git commit -m "feat(dashboard): add WorkflowTracker page"
```

---

### Task 14: Root App Component

**Files:**
- Create: `dashboard/src/app.tsx`
- Create: `dashboard/src/app.test.tsx`

**Step 1: Write the failing test**

```tsx
import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { App } from "./app.js";
import { createStore } from "./store.js";

describe("App", () => {
  it("renders tab bar and agent monitor by default", () => {
    const store = createStore();
    const { lastFrame } = render(<App store={store} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Agent Monitor");
    expect(frame).toContain("Workflow Tracker");
    expect(frame).toContain("Waiting");
  });

  it("switches to workflow tracker page", () => {
    const store = createStore();
    store.setActivePage("workflow-tracker");
    const { lastFrame } = render(<App store={store} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Workflow Pipeline");
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd dashboard && npx vitest run src/app.test.tsx`
Expected: FAIL

**Step 3: Write minimal implementation**

```tsx
import React from "react";
import { Box, useInput } from "ink";
import { TabBar } from "./components/tab-bar.js";
import { AgentMonitorPage } from "./pages/agent-monitor.js";
import { WorkflowTrackerPage } from "./pages/workflow-tracker.js";
import { useStore } from "./use-store.js";
import type { Store } from "./store.js";
import type { DashboardState } from "./types.js";

interface AppProps {
  store: Store;
}

export function App({ store }: AppProps) {
  const state = useStore(store);

  useInput((input, key) => {
    // Tab switching
    if (input === "1") store.setActivePage("agent-monitor");
    if (input === "2") store.setActivePage("workflow-tracker");
    if (key.leftArrow) store.setActivePage("agent-monitor");
    if (key.rightArrow) store.setActivePage("workflow-tracker");

    // Agent selection (on agent monitor page)
    if (state.activePage === "agent-monitor") {
      const agents = state.agents;
      const currentIdx = agents.findIndex((a) => a.id === state.selectedAgentId);

      if (key.upArrow) {
        const newIdx = Math.max(0, currentIdx - 1);
        if (agents[newIdx]) store.selectAgent(agents[newIdx].id);
      }
      if (key.downArrow) {
        const newIdx = Math.min(agents.length - 1, currentIdx + 1);
        if (agents[newIdx]) store.selectAgent(agents[newIdx].id);
      }
    }
  });

  return (
    <Box flexDirection="column" width="100%" height="100%">
      <TabBar activePage={state.activePage} onSwitch={store.setActivePage} />

      {state.activePage === "agent-monitor" ? (
        <AgentMonitorPage
          agents={state.agents}
          selectedAgentId={state.selectedAgentId}
          onSelectAgent={store.selectAgent}
        />
      ) : (
        <WorkflowTrackerPage
          pipeline={state.pipeline}
          activeSkills={state.activeSkills}
          planTasks={state.planTasks}
        />
      )}
    </Box>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd dashboard && npx vitest run src/app.test.tsx`
Expected: All 2 tests PASS

**Step 5: Commit**

```bash
git add dashboard/src/app.tsx dashboard/src/app.test.tsx
git commit -m "feat(dashboard): add root App with tab routing and keybindings"
```

---

### Task 15: CLI Entry Point

**Files:**
- Create: `dashboard/bin/hyperpow-dash.ts`

**Step 1: Create the CLI entry point**

```typescript
#!/usr/bin/env tsx
import * as os from "node:os";
import * as path from "node:path";
import * as readline from "node:readline";
import React from "react";
import { render } from "ink";
import { App } from "../src/app.js";
import { createStore } from "../src/store.js";
import { createEventServer, SOCKET_PATH } from "../src/server.js";
import { parseLogLine, findActiveLogFile } from "../src/log-parser.js";
import { watch } from "chokidar";

async function main() {
  const store = createStore();

  // Start Unix socket server for hook events
  const server = createEventServer(SOCKET_PATH, (event) => {
    store.handleHookEvent(event);
  });
  await server.listen();

  // Find and tail the active conversation log
  const homeDir = os.homedir();
  const cwd = process.cwd();
  const projectKey = cwd.replace(/\//g, "-");
  const logDir = path.join(homeDir, ".claude", "projects", projectKey);
  const logFile = findActiveLogFile(logDir);

  let filePosition = 0;

  function tailLogFile(filePath: string) {
    const fs = await import("node:fs");
    const content = fs.readFileSync(filePath, "utf-8");
    const newContent = content.slice(filePosition);
    filePosition = content.length;

    const lines = newContent.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = parseLogLine(line);
      if (msg) {
        store.handleLogMessage(msg);
      }
    }
  }

  if (logFile) {
    // Read existing content
    const fs = await import("node:fs");
    const content = fs.readFileSync(logFile, "utf-8");
    filePosition = content.length;

    // Parse existing content for initial state
    const lines = content.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = parseLogLine(line);
      if (msg) {
        store.handleLogMessage(msg);
      }
    }

    // Watch for changes
    const watcher = watch(logFile, { persistent: true });
    watcher.on("change", () => {
      tailLogFile(logFile);
    });
  }

  // Also watch the log directory for new files
  if (logDir) {
    const dirWatcher = watch(logDir, { persistent: true, ignoreInitial: true });
    dirWatcher.on("add", (newFile: string) => {
      if (newFile.endsWith(".jsonl")) {
        filePosition = 0;
        const watcher = watch(newFile, { persistent: true });
        watcher.on("change", () => {
          tailLogFile(newFile);
        });
      }
    });
  }

  // Render the UI
  const instance = render(React.createElement(App, { store }));

  // Clean up on exit
  process.on("SIGINT", async () => {
    instance.unmount();
    await server.close();
    process.exit(0);
  });

  process.on("SIGTERM", async () => {
    instance.unmount();
    await server.close();
    process.exit(0);
  });

  await instance.waitUntilExit();
  await server.close();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
```

**Step 2: Verify it compiles**

Run: `cd dashboard && npx tsc --noEmit`
Expected: No errors (or only minor import issues to fix)

**Step 3: Commit**

```bash
git add dashboard/bin/hyperpow-dash.ts
git commit -m "feat(dashboard): add CLI entry point with log tailing and socket server"
```

---

### Task 16: Hook Scripts

**Files:**
- Create: `hooks/pre-tool-use.sh`
- Create: `hooks/post-tool-use.sh`
- Create: `hooks/stop.sh`
- Modify: `hooks/hooks.json`

**Step 1: Create pre-tool-use.sh**

```bash
#!/usr/bin/env bash
# PreToolUse hook - emit tool-call event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

# Read hook input from stdin
INPUT=$(cat)

TOOL=$(echo "$INPUT" | grep -o '"tool_name":"[^"]*"' | head -1 | cut -d'"' -f4)
TOOL_USE_ID=$(echo "$INPUT" | grep -o '"tool_use_id":"[^"]*"' | head -1 | cut -d'"' -f4)

# Fire and forget
echo "{\"type\":\"tool-call\",\"tool\":\"${TOOL}\",\"status\":\"started\",\"toolUseId\":\"${TOOL_USE_ID}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
```

**Step 2: Create post-tool-use.sh**

```bash
#!/usr/bin/env bash
# PostToolUse hook - emit tool-result event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

# Read hook input from stdin
INPUT=$(cat)

TOOL=$(echo "$INPUT" | grep -o '"tool_name":"[^"]*"' | head -1 | cut -d'"' -f4)
TOOL_USE_ID=$(echo "$INPUT" | grep -o '"tool_use_id":"[^"]*"' | head -1 | cut -d'"' -f4)

# Fire and forget
echo "{\"type\":\"tool-result\",\"tool\":\"${TOOL}\",\"status\":\"success\",\"toolUseId\":\"${TOOL_USE_ID}\",\"summary\":\"\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
```

**Step 3: Create stop.sh**

```bash
#!/usr/bin/env bash
# Stop hook - emit session-end event to dashboard
set -euo pipefail

SOCKET="/tmp/hyperpow-dash.sock"

# Only emit if dashboard is running
[ -S "$SOCKET" ] || exit 0

TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

echo "{\"type\":\"session-end\",\"timestamp\":\"${TIMESTAMP}\"}" | nc -U -w1 "$SOCKET" 2>/dev/null || true

exit 0
```

**Step 4: Make scripts executable**

Run: `chmod +x hooks/pre-tool-use.sh hooks/post-tool-use.sh hooks/stop.sh`

**Step 5: Update hooks.json**

Replace the entire contents of `hooks/hooks.json` with:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume|clear|compact",
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/session-start.sh",
            "async": true
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/pre-tool-use.sh",
            "async": true
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/post-tool-use.sh",
            "async": true
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/stop.sh",
            "async": true
          }
        ]
      }
    ]
  }
}
```

**Step 6: Verify hooks.json is valid JSON**

Run: `python3 -c "import json; json.load(open('hooks/hooks.json')); print('VALID')"`
Expected: VALID

**Step 7: Commit**

```bash
git add hooks/pre-tool-use.sh hooks/post-tool-use.sh hooks/stop.sh hooks/hooks.json
git commit -m "feat(hooks): add dashboard event hooks for PreToolUse, PostToolUse, Stop"
```

---

### Task 17: Run Full Test Suite and Manual Verification

**Step 1: Run all tests**

Run: `cd dashboard && npx vitest run`
Expected: All tests pass (store: 9, log-parser: 7, server: 3, components: ~13, pages: ~4, app: 2 = ~38 total)

**Step 2: Verify the dashboard starts**

Run: `cd dashboard && npx tsx bin/hyperpow-dash.ts`
Expected: Terminal UI renders with tab bar, "Waiting for agent activity..." message. Press `q` to quit.

**Step 3: Verify hooks don't error when dashboard isn't running**

Run: `echo '{}' | bash hooks/pre-tool-use.sh; echo $?`
Expected: Exit code 0 (silent failure)

**Step 4: Commit any fixes**

If any fixes were needed:
```bash
git add -A
git commit -m "fix(dashboard): address test/build issues from integration"
```
