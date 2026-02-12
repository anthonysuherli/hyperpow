import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { PlanTasks } from "./plan-tasks.js";
import type { PlanTask } from "../types.js";

describe("PlanTasks", () => {
  it("shows placeholder when no tasks", () => {
    const { lastFrame } = render(<PlanTasks tasks={[]} />);
    expect(lastFrame()!).toContain("No plan");
  });

  it("renders task names and statuses", () => {
    const tasks: PlanTask[] = [
      { number: 1, name: "Setup project", status: "done", review: "approved" },
      { number: 2, name: "Add auth", status: "in-progress", agent: "Implementer", review: "none" },
      { number: 3, name: "Add tests", status: "pending", review: "none" },
    ];
    const { lastFrame } = render(<PlanTasks tasks={tasks} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Setup project");
    expect(frame).toContain("Add auth");
    expect(frame).toContain("Add tests");
    expect(frame).toContain("Implementer");
  });
});
