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
      <AgentMonitorPage agents={[mockAgent]} selectedAgentId="main" onSelectAgent={() => {}} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Main");
    expect(frame).toContain("Agents");
  });

  it("renders empty state", () => {
    const { lastFrame } = render(
      <AgentMonitorPage agents={[]} selectedAgentId={null} onSelectAgent={() => {}} />,
    );
    expect(lastFrame()!).toContain("Waiting");
  });
});
