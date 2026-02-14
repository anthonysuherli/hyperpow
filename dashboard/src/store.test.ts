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

  it("tracks supporting skills in activeSkills", () => {
    store.handleLogMessage({
      uuid: "msg-1",
      timestamp: "2026-01-01T00:00:01Z",
      type: "assistant",
      toolName: "Skill",
      toolInput: { skill: "superpowers:test-driven-development" },
    });
    const state = store.getState();
    // Supporting skills should appear in activeSkills even without a pipeline stage
    expect(state.activeSkills).toHaveLength(1);
    expect(state.activeSkills[0]!.name).toBe("test-driven-development");
    // Pipeline should remain unchanged
    expect(state.pipeline.every((p) => p.status === "inactive")).toBe(true);
  });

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
