import React from "react";
import { Box, Text } from "ink";
import type { PlanTask, TaskStatus, ReviewStatus } from "../types.js";

interface PlanTasksProps {
  tasks: PlanTask[];
}

const statusDisplay: Record<TaskStatus, { icon: string; color: string }> = {
  pending: { icon: "⏸", color: "gray" },
  "in-progress": { icon: "🔄", color: "cyan" },
  done: { icon: "✅", color: "green" },
  blocked: { icon: "🚫", color: "red" },
};

const reviewDisplay: Record<ReviewStatus, string> = {
  none: "—",
  "spec-review": "⏳ Spec",
  "quality-review": "⏳ Quality",
  approved: "✅ Approved",
};

export function PlanTasks({ tasks }: PlanTasksProps): React.ReactElement {
  if (tasks.length === 0) {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Text color="gray">No plan loaded</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" paddingX={1}>
      {/* Header row */}
      <Box gap={1}>
        <Text bold color="white">
          <Text>{pad("#", 3)}</Text>
          <Text>{pad("Task", 24)}</Text>
          <Text>{pad("Status", 10)}</Text>
          <Text>{pad("Agent", 16)}</Text>
          <Text>Review</Text>
        </Text>
      </Box>
      {/* Task rows */}
      {tasks.map((task) => {
        const status = statusDisplay[task.status];
        const review = reviewDisplay[task.review];
        return (
          <Box key={task.number} gap={1}>
            <Text color="gray">{pad(String(task.number), 3)}</Text>
            <Text>{pad(task.name, 24)}</Text>
            <Text color={status.color}>{pad(`${status.icon} ${task.status}`, 10)}</Text>
            <Text color="cyan">{pad(task.agent ?? "—", 16)}</Text>
            <Text>{review}</Text>
          </Box>
        );
      })}
    </Box>
  );
}

function pad(str: string, width: number): string {
  if (str.length >= width) return str;
  return str + " ".repeat(width - str.length);
}
