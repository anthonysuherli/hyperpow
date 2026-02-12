import React from "react";
import { Box, Text } from "ink";
import type { Agent, ToolCall, ContextRead } from "../types.js";

interface ConversationDetailProps {
  agent: Agent | null;
}

const MAX_TOOL_CALLS = 10;
const MAX_CONTEXT_READS = 8;

const toolStatusIcon: Record<ToolCall["status"], { icon: string; color: string }> = {
  pending: { icon: "\u25CB", color: "yellow" },
  success: { icon: "\u2714", color: "green" },
  error: { icon: "\u2718", color: "red" },
};

function shortenPath(filePath: string): string {
  const parts = filePath.split("/");
  return parts[parts.length - 1] ?? filePath;
}

function TokenSummary({ agent }: { agent: Agent }): React.ReactElement {
  const { inputTokens, outputTokens, cacheReadTokens, cacheCreationTokens } = agent.tokenUsage;
  return (
    <Box gap={2}>
      <Text color="gray">in:</Text>
      <Text>{inputTokens}</Text>
      <Text color="gray">out:</Text>
      <Text>{outputTokens}</Text>
      <Text color="gray">cache-r:</Text>
      <Text>{cacheReadTokens}</Text>
      <Text color="gray">cache-w:</Text>
      <Text>{cacheCreationTokens}</Text>
    </Box>
  );
}

function ToolCallRow({ call }: { call: ToolCall }): React.ReactElement {
  const { icon, color } = toolStatusIcon[call.status];
  return (
    <Box gap={1}>
      <Text color={color}>{icon}</Text>
      <Text bold>{call.tool}</Text>
      {call.summary ? <Text color="gray">{call.summary}</Text> : null}
    </Box>
  );
}

function ContextReadRow({ read }: { read: ContextRead }): React.ReactElement {
  return (
    <Box gap={1}>
      <Text color="cyan">{shortenPath(read.filePath)}</Text>
      {read.lineRange ? <Text color="gray">:{read.lineRange}</Text> : null}
    </Box>
  );
}

export function ConversationDetail({ agent }: ConversationDetailProps): React.ReactElement {
  if (!agent) {
    return (
      <Box paddingX={1} flexDirection="column">
        <Text color="gray">Select an agent to view details</Text>
      </Box>
    );
  }

  const recentToolCalls = agent.toolCalls.slice(-MAX_TOOL_CALLS);
  const recentReads = agent.contextReads.slice(-MAX_CONTEXT_READS);

  return (
    <Box flexDirection="column" paddingX={1} gap={1}>
      {/* Header */}
      <Box flexDirection="column">
        <Text bold color="cyan">{agent.name}</Text>
        <TokenSummary agent={agent} />
      </Box>

      {/* Context Reads */}
      {recentReads.length > 0 ? (
        <Box flexDirection="column">
          <Text bold color="gray">Context Reads</Text>
          {recentReads.map((read, i) => (
            <ContextReadRow key={`${read.filePath}-${i}`} read={read} />
          ))}
        </Box>
      ) : null}

      {/* Tool Calls */}
      {recentToolCalls.length > 0 ? (
        <Box flexDirection="column">
          <Text bold color="gray">Tool Calls</Text>
          {recentToolCalls.map((call) => (
            <ToolCallRow key={call.id} call={call} />
          ))}
        </Box>
      ) : null}
    </Box>
  );
}
