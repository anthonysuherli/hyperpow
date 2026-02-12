import React from "react";
import { Box, Text } from "ink";
import type { SkillState, ActiveSkill } from "../types.js";

interface SkillPipelineProps {
  pipeline: SkillState[];
  activeSkills: ActiveSkill[];
}

const stageLabels: Record<string, string> = {
  brainstorming: "Brainstorm",
  "writing-plans": "Plan",
  "executing-plans": "Execute",
  "finishing-branch": "Finish",
};

const statusIcon: Record<string, string> = {
  inactive: "○",
  active: "●",
  completed: "✓",
};

const statusColor: Record<string, string> = {
  inactive: "gray",
  active: "cyan",
  completed: "green",
};

// Skills that are part of the main pipeline and should NOT be shown in "Active" list
const mainPipelineSkills = new Set([
  "brainstorming",
  "writing-plans",
  "executing-plans",
  "finishing-a-development-branch",
  "subagent-driven-development",
]);

export function SkillPipeline({ pipeline, activeSkills }: SkillPipelineProps): React.ReactElement {
  const supportingSkills = activeSkills.filter(
    (skill) => !mainPipelineSkills.has(skill.name),
  );

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box gap={1}>
        {pipeline.map((stage, index) => {
          const label = stageLabels[stage.stage] ?? stage.stage;
          const icon = statusIcon[stage.status] ?? "○";
          const color = statusColor[stage.status] ?? "gray";
          const isActive = stage.status === "active";
          const showArrow = index < pipeline.length - 1;

          return (
            <Box key={stage.stage} gap={1}>
              <Text color={color} bold={isActive}>
                {icon} {label}
              </Text>
              {showArrow ? <Text color="gray">→</Text> : null}
            </Box>
          );
        })}
      </Box>
      {supportingSkills.length > 0 ? (
        <Box marginTop={1}>
          <Text color="cyan">Active: {supportingSkills.map((s) => s.name).join(", ")}</Text>
        </Box>
      ) : null}
    </Box>
  );
}
