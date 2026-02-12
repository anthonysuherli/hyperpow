import React from "react";
import { Box, Text } from "ink";
import type { Agent } from "../types.js";

interface AgentListProps {
  agents: Agent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const statusOrder: Record<Agent["status"], number> = {
  active: 0,
  waiting: 1,
  completed: 2,
};

const statusColor: Record<Agent["status"], string> = {
  active: "green",
  waiting: "yellow",
  completed: "gray",
};

function formatDuration(startedAt: number, completedAt?: number): string {
  const end = completedAt ?? Date.now();
  const seconds = Math.floor((end - startedAt) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m${remainingSeconds}s`;
}

export function AgentList({ agents, selectedId, onSelect }: AgentListProps): React.ReactElement {
  if (agents.length === 0) {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Text color="gray">Waiting for agents...</Text>
      </Box>
    );
  }

  const sorted = [...agents].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

  return (
    <Box flexDirection="column" paddingX={1}>
      {sorted.map((agent) => {
        const isSelected = agent.id === selectedId;
        const dot = statusColor[agent.status];
        return (
          <Box key={agent.id} gap={1}>
            <Text>{isSelected ? "\u25B8" : " "}</Text>
            <Text color={dot}>{"\u25CF"}</Text>
            <Text bold={isSelected}>{agent.name}</Text>
            <Text color="gray">{formatDuration(agent.startedAt, agent.completedAt)}</Text>
            {agent.currentAction ? (
              <Text color="cyan">{agent.currentAction}</Text>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
