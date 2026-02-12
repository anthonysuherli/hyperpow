import fs from "node:fs";
import path from "node:path";
import type { LogMessage, TokenUsage } from "./types.js";

interface RawLogEntry {
  type: string;
  uuid?: string;
  timestamp?: string;
  sessionId?: string;
  message?: {
    role?: "user" | "assistant";
    content?: string | ContentBlock[];
    usage?: {
      input_tokens: number;
      output_tokens: number;
      cache_read_input_tokens: number;
      cache_creation_input_tokens: number;
    };
  };
  [key: string]: unknown;
}

interface TextBlock {
  type: "text";
  text: string;
}

interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
}

interface ToolResultBlock {
  type: "tool_result";
  tool_use_id: string;
  content: string;
  is_error: boolean;
}

type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;

/**
 * Parses a single JSONL line into a LogMessage.
 * Returns null for invalid JSON, progress messages, and file-history-snapshot entries.
 */
export function parseLogLine(line: string): LogMessage | null {
  let entry: RawLogEntry;
  try {
    entry = JSON.parse(line) as RawLogEntry;
  } catch {
    return null;
  }

  // Skip non-message types
  if (
    entry.type === "progress" ||
    entry.type === "file-history-snapshot"
  ) {
    return null;
  }

  // Only handle user and assistant types
  if (entry.type !== "user" && entry.type !== "assistant") {
    return null;
  }

  const msg: LogMessage = {
    uuid: entry.uuid ?? "",
    timestamp: entry.timestamp ?? "",
    type: entry.type as "user" | "assistant",
    role: entry.message?.role,
    sessionId: entry.sessionId,
  };

  const content = entry.message?.content;

  // Extract text and tool information from content
  if (typeof content === "string") {
    msg.text = content;
  } else if (Array.isArray(content)) {
    for (const block of content) {
      if (block.type === "text") {
        msg.text = (block as TextBlock).text;
      } else if (block.type === "tool_use") {
        const toolBlock = block as ToolUseBlock;
        msg.toolName = toolBlock.name;
        msg.toolInput = toolBlock.input;
      } else if (block.type === "tool_result") {
        const resultBlock = block as ToolResultBlock;
        msg.toolResult = resultBlock.content;
        msg.isError = resultBlock.is_error;
      }
    }
  }

  // Extract token usage
  const usage = entry.message?.usage;
  if (usage) {
    msg.tokenUsage = {
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens,
      cacheCreationTokens: usage.cache_creation_input_tokens,
    } satisfies TokenUsage;
  }

  return msg;
}

/**
 * Finds the most recently modified .jsonl file in the given directory.
 * Returns null if the directory doesn't exist or has no .jsonl files.
 */
export function findActiveLogFile(projectLogDir: string): string | null {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(projectLogDir, { withFileTypes: true });
  } catch {
    return null;
  }

  let newest: { name: string; mtimeMs: number } | null = null;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".jsonl")) {
      continue;
    }
    const fullPath = path.join(projectLogDir, entry.name);
    const stat = fs.statSync(fullPath);
    if (newest === null || stat.mtimeMs > newest.mtimeMs) {
      newest = { name: fullPath, mtimeMs: stat.mtimeMs };
    }
  }

  return newest?.name ?? null;
}
