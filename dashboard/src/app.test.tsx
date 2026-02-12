import React from "react";
import { describe, it, expect } from "vitest";
import { render } from "ink-testing-library";
import { App } from "./app.js";
import { createStore } from "./store.js";

describe("App", () => {
  it("renders tab bar and agent monitor by default", () => {
    const store = createStore();
    const { lastFrame } = render(<App store={store} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Agent Monitor");
    expect(frame).toContain("Workflow Tracker");
    expect(frame).toContain("Waiting");
  });

  it("switches to workflow tracker page", () => {
    const store = createStore();
    store.setActivePage("workflow-tracker");
    const { lastFrame } = render(<App store={store} />);
    const frame = lastFrame()!;
    expect(frame).toContain("Workflow Pipeline");
  });
});
