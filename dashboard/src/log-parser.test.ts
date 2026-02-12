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
