import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { WorkflowTrackerPage } from "./workflow-tracker.js";
import type { SkillState, PlanTask } from "../types.js";

describe("WorkflowTrackerPage", () => {
  const pipeline: SkillState[] = [
    { stage: "brainstorming", status: "completed" },
    { stage: "writing-plans", status: "active" },
    { stage: "executing-plans", status: "inactive" },
    { stage: "finishing-branch", status: "inactive" },
  ];

  it("renders pipeline and task sections", () => {
    const tasks: PlanTask[] = [
      { number: 1, name: "Setup", status: "done", review: "approved" },
    ];
    const { lastFrame } = render(
      <WorkflowTrackerPage pipeline={pipeline} activeSkills={[]} planTasks={tasks} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Workflow Pipeline");
    expect(frame).toContain("Plan Tasks");
    expect(frame).toContain("Setup");
  });

  it("renders empty plan state", () => {
    const { lastFrame } = render(
      <WorkflowTrackerPage pipeline={pipeline} activeSkills={[]} planTasks={[]} />,
    );
    expect(lastFrame()!).toContain("No plan");
  });
});
