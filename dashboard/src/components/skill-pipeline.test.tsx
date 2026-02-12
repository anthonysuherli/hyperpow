import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { SkillPipeline } from "./skill-pipeline.js";
import type { SkillState, ActiveSkill } from "../types.js";

describe("SkillPipeline", () => {
  const defaultPipeline: SkillState[] = [
    { stage: "brainstorming", status: "inactive" },
    { stage: "writing-plans", status: "inactive" },
    { stage: "executing-plans", status: "inactive" },
    { stage: "finishing-branch", status: "inactive" },
  ];

  it("renders all pipeline stages", () => {
    const { lastFrame } = render(
      <SkillPipeline pipeline={defaultPipeline} activeSkills={[]} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Brainstorm");
    expect(frame).toContain("Plan");
    expect(frame).toContain("Execute");
    expect(frame).toContain("Finish");
  });

  it("shows active stage differently", () => {
    const pipeline: SkillState[] = [
      { stage: "brainstorming", status: "completed" },
      { stage: "writing-plans", status: "active" },
      { stage: "executing-plans", status: "inactive" },
      { stage: "finishing-branch", status: "inactive" },
    ];
    const { lastFrame } = render(
      <SkillPipeline pipeline={pipeline} activeSkills={[]} />,
    );
    expect(lastFrame()!).toContain("Plan");
  });

  it("shows active supporting skills", () => {
    const activeSkills: ActiveSkill[] = [
      { name: "test-driven-development", startedAt: Date.now() },
    ];
    const { lastFrame } = render(
      <SkillPipeline pipeline={defaultPipeline} activeSkills={activeSkills} />,
    );
    expect(lastFrame()!).toContain("test-driven-development");
  });
});
