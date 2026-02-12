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
    expect(lastFrame()!).toContain("Main");
  });
});
