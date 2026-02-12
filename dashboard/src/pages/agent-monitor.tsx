import React from "react";
import { Box, Text } from "ink";
import type { Agent } from "../types.js";
import { AgentList } from "../components/agent-list.js";
import { ConversationDetail } from "../components/conversation-detail.js";

interface AgentMonitorPageProps {
  agents: Agent[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string) => void;
}

export function AgentMonitorPage({
  agents,
  selectedAgentId,
  onSelectAgent,
}: AgentMonitorPageProps): React.ReactElement {
  const selectedAgent = agents.find((a) => a.id === selectedAgentId) ?? null;

  if (agents.length === 0) {
    return (
      <Box flexDirection="row">
        <Box width="40%" borderStyle="single" flexDirection="column">
          <Text bold> Agents </Text>
          <Text color="gray"> Waiting for agents...</Text>
        </Box>
        <Box flexGrow={1} borderStyle="single" flexDirection="column">
          <ConversationDetail agent={null} />
        </Box>
      </Box>
    );
  }

  return (
    <Box flexDirection="row">
      <Box width="40%" borderStyle="single" flexDirection="column">
        <Text bold> Agents </Text>
        <AgentList agents={agents} selectedId={selectedAgentId} onSelect={onSelectAgent} />
      </Box>
      <Box flexGrow={1} borderStyle="single" flexDirection="column">
        <ConversationDetail agent={selectedAgent} />
      </Box>
    </Box>
  );
}
