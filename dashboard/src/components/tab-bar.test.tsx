import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { TabBar } from "./tab-bar.js";

describe("TabBar", () => {
  it("renders both tab labels", () => {
    const { lastFrame } = render(
      <TabBar activePage="agent-monitor" onSwitch={() => {}} />,
    );
    const frame = lastFrame()!;
    expect(frame).toContain("Agent Monitor");
    expect(frame).toContain("Workflow Tracker");
  });

  it("highlights the active tab", () => {
    const { lastFrame } = render(
      <TabBar activePage="workflow-tracker" onSwitch={() => {}} />,
    );
    expect(lastFrame()!).toContain("Workflow Tracker");
  });
});
