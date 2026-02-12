#!/usr/bin/env tsx
import * as os from "node:os";
import * as path from "node:path";
import * as fs from "node:fs";
import React from "react";
import { render } from "ink";
import { App } from "../src/app.js";
import { createStore } from "../src/store.js";
import { createEventServer, SOCKET_PATH } from "../src/server.js";
import { parseLogLine, findActiveLogFile } from "../src/log-parser.js";
import { watch } from "chokidar";

async function main() {
  const store = createStore();

  // Start Unix socket server for hook events
  const server = createEventServer(SOCKET_PATH, (event) => {
    store.handleHookEvent(event);
  });
  await server.listen();

  // Find and tail the active conversation log
  const homeDir = os.homedir();
  const cwd = process.cwd();
  const projectKey = cwd.replaceAll("/", "-");
  const logDir = path.join(homeDir, ".claude", "projects", projectKey);

  let filePosition = 0;
  let currentLogFile: string | null = null;

  function tailLogFile(filePath: string) {
    const content = fs.readFileSync(filePath, "utf-8");
    const newContent = content.slice(filePosition);
    filePosition = content.length;

    const lines = newContent.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = parseLogLine(line);
      if (msg) {
        store.handleLogMessage(msg);
      }
    }
  }

  const logFile = findActiveLogFile(logDir);

  if (logFile) {
    currentLogFile = logFile;
    // Read existing content for initial state
    const content = fs.readFileSync(logFile, "utf-8");
    filePosition = content.length;

    // Parse existing content
    const lines = content.split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = parseLogLine(line);
      if (msg) {
        store.handleLogMessage(msg);
      }
    }

    // Watch for changes
    const watcher = watch(logFile, { persistent: true });
    watcher.on("change", () => {
      tailLogFile(logFile);
    });
  }

  // Also watch the log directory for new files
  if (fs.existsSync(logDir)) {
    const dirWatcher = watch(logDir, { persistent: true, ignoreInitial: true });
    dirWatcher.on("add", (newFile: string) => {
      if (newFile.endsWith(".jsonl")) {
        currentLogFile = newFile;
        filePosition = 0;
        const watcher = watch(newFile, { persistent: true });
        watcher.on("change", () => {
          tailLogFile(newFile);
        });
      }
    });
  }

  // Render the UI
  const instance = render(React.createElement(App, { store }));

  // Clean up on exit
  const cleanup = async () => {
    instance.unmount();
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  // waitUntilExit resolves when user presses q or Ctrl+C in TTY mode.
  // In non-TTY mode (background/piped), keep running via socket server.
  instance.waitUntilExit().then(async () => {
    await server.close();
  });
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
