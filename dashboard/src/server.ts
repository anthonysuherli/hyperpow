import * as net from "node:net";
import * as fs from "node:fs";
import type { HookEvent } from "./types.js";

export const SOCKET_PATH = "/tmp/hyperpow-dash.sock";

export function createEventServer(
  socketPath: string,
  onEvent: (event: HookEvent) => void,
) {
  const server = net.createServer((connection) => {
    let buffer = "";

    connection.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      // Keep the last (possibly incomplete) segment in the buffer
      buffer = lines.pop()!;

      for (const line of lines) {
        if (line.trim() === "") continue;
        try {
          const parsed = JSON.parse(line) as HookEvent;
          onEvent(parsed);
        } catch {
          // Ignore invalid JSON silently
        }
      }
    });

    connection.on("end", () => {
      // Process any remaining data in the buffer
      if (buffer.trim() !== "") {
        try {
          const parsed = JSON.parse(buffer) as HookEvent;
          onEvent(parsed);
        } catch {
          // Ignore invalid JSON silently
        }
      }
    });
  });

  return {
    listen(): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        // Remove stale socket file first
        try {
          fs.unlinkSync(socketPath);
        } catch {
          // File may not exist, that's fine
        }

        server.on("error", reject);
        server.listen(socketPath, () => {
          resolve();
        });
      });
    },

    close(): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        server.close((err) => {
          // Remove socket file on close
          try {
            fs.unlinkSync(socketPath);
          } catch {
            // File may already be removed
          }

          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });
    },
  };
}
