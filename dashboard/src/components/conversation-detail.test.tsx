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
