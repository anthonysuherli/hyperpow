import React from "react";
import { Box, Text } from "ink";
import type { DashboardState } from "../types.js";

interface TabBarProps {
  activePage: DashboardState["activePage"];
  onSwitch: (page: DashboardState["activePage"]) => void;
}

const tabs: { key: DashboardState["activePage"]; label: string; shortcut: string }[] = [
  { key: "agent-monitor", label: "Agent Monitor", shortcut: "1" },
  { key: "workflow-tracker", label: "Workflow Tracker", shortcut: "2" },
];

export function TabBar({ activePage, onSwitch }: TabBarProps): React.ReactElement {
  return (
    <Box borderStyle="single" borderBottom borderTop={false} borderLeft={false} borderRight={false} paddingX={1} gap={2}>
      {tabs.map((tab) => {
        const isActive = activePage === tab.key;
        return (
          <Text key={tab.key} bold={isActive} color={isActive ? "cyan" : "gray"}>
            [{tab.shortcut}] {tab.label}
          </Text>
        );
      })}
    </Box>
  );
}
