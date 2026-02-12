import { describe, it, expect, afterEach } from "vitest";
import * as net from "node:net";
import * as fs from "node:fs";
import { createEventServer, SOCKET_PATH } from "./server.js";

const TEST_SOCKET = "/tmp/hyperpow-dash-test.sock";

describe("createEventServer", () => {
  let cleanup: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (cleanup) await cleanup();
    cleanup = undefined;
    try {
      fs.unlinkSync(TEST_SOCKET);
    } catch {}
  });

  it("starts listening on socket path", async () => {
    const events: unknown[] = [];
    const server = createEventServer(TEST_SOCKET, (event) => {
      events.push(event);
    });
    cleanup = server.close;
    await server.listen();

    expect(fs.existsSync(TEST_SOCKET)).toBe(true);
  });

  it("receives and parses JSON events", async () => {
    const events: unknown[] = [];
    const server = createEventServer(TEST_SOCKET, (event) => {
      events.push(event);
    });
    cleanup = server.close;
    await server.listen();

    await new Promise<void>((resolve, reject) => {
      const client = net.createConnection(TEST_SOCKET, () => {
        client.write(
          JSON.stringify({ type: "session-start", timestamp: "2026-01-01T00:00:00Z", projectDir: "/test" }) + "\n",
        );
        client.end();
        setTimeout(() => {
          resolve();
        }, 50);
      });
      client.on("error", reject);
    });

    expect(events).toHaveLength(1);
    expect((events[0] as { type: string }).type).toBe("session-start");
  });

  it("handles invalid JSON gracefully", async () => {
    const events: unknown[] = [];
    const server = createEventServer(TEST_SOCKET, (event) => {
      events.push(event);
    });
    cleanup = server.close;
    await server.listen();

    await new Promise<void>((resolve, reject) => {
      const client = net.createConnection(TEST_SOCKET, () => {
        client.write("not json\n");
        client.end();
        setTimeout(resolve, 50);
      });
      client.on("error", reject);
    });

    expect(events).toHaveLength(0);
  });
});
