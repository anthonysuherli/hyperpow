import React from "react";
import { Box, Text } from "ink";
import type { SkillState, ActiveSkill, PlanTask } from "../types.js";
import { SkillPipeline } from "../components/skill-pipeline.js";
import { PlanTasks } from "../components/plan-tasks.js";

interface WorkflowTrackerPageProps {
  pipeline: SkillState[];
  activeSkills: ActiveSkill[];
  planTasks: PlanTask[];
}

export function WorkflowTrackerPage({
  pipeline,
  activeSkills,
  planTasks,
}: WorkflowTrackerPageProps): React.ReactElement {
  return (
    <Box flexDirection="column">
      <Box borderStyle="single" flexDirection="column">
        <Text bold> Workflow Pipeline </Text>
        <SkillPipeline pipeline={pipeline} activeSkills={activeSkills} />
      </Box>
      <Box flexGrow={1} borderStyle="single" flexDirection="column">
        <Text bold> Plan Tasks </Text>
        <PlanTasks tasks={planTasks} />
      </Box>
    </Box>
  );
}
