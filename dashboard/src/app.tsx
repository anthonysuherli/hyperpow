import React from "react";
import { Box, useApp, useInput } from "ink";
import type { Store } from "./store.js";
import { useStore } from "./use-store.js";
import { TabBar } from "./components/tab-bar.js";
import { AgentMonitorPage } from "./pages/agent-monitor.js";
import { WorkflowTrackerPage } from "./pages/workflow-tracker.js";

interface AppProps {
  store: Store;
}

export function App({ store }: AppProps): React.ReactElement {
  const state = useStore(store);
  const { exit } = useApp();

  const isRawModeSupported = process.stdin.isTTY ?? false;

  useInput(
    (input, key) => {
      if (input === "q") {
        exit();
        return;
      }
      if (input === "1" || key.leftArrow) {
        store.setActivePage("agent-monitor");
      } else if (input === "2" || key.rightArrow) {
        store.setActivePage("workflow-tracker");
      } else if (state.activePage === "agent-monitor") {
        if (key.upArrow || key.downArrow) {
          const { agents, selectedAgentId } = state;
          if (agents.length === 0) return;

          const currentIndex = agents.findIndex(
            (a) => a.id === selectedAgentId,
          );
          let nextIndex: number;

          if (key.upArrow) {
            nextIndex =
              currentIndex <= 0 ? agents.length - 1 : currentIndex - 1;
          } else {
            nextIndex =
              currentIndex >= agents.length - 1 ? 0 : currentIndex + 1;
          }

          store.selectAgent(agents[nextIndex]!.id);
        }
      }
    },
    { isActive: isRawModeSupported },
  );

  return (
    <Box flexDirection="column" height="100%">
      <TabBar activePage={state.activePage} onSwitch={store.setActivePage} />
      {state.activePage === "agent-monitor" ? (
        <AgentMonitorPage
          agents={state.agents}
          selectedAgentId={state.selectedAgentId}
          onSelectAgent={store.selectAgent}
        />
      ) : (
        <WorkflowTrackerPage
          pipeline={state.pipeline}
          activeSkills={state.activeSkills}
          planTasks={state.planTasks}
        />
      )}
    </Box>
  );
}
