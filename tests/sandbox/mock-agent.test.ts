/**
 * Mock Agent Tests
 * 
 * Tests using the mock agent for fast iteration without API keys.
 * 
 * Run with: npm run test:sandbox
 */

import { describe, it, expect, beforeAll } from "vitest";
import { SandboxAgent } from "sandbox-agent";

describe("Mock Agent Tests", () => {
  let sdk: SandboxAgent;

  beforeAll(async () => {
    // Start local sandbox-agent with mock agent
    sdk = await SandboxAgent.start();
  });

  describe("Session Management", () => {
    it("should create a mock session", async () => {
      const session = await sdk.createSession({
        agent: "mock",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      expect(session.id).toBeDefined();
    });

    it("should send prompt to mock agent", async () => {
      const session = await sdk.createSession({
        agent: "mock",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      const result = await session.prompt([
        { type: "text", text: "Hello mock agent" },
      ]);

      expect(result.stopReason).toBeDefined();
    });

    it("should receive events from mock agent", async () => {
      const session = await sdk.createSession({
        agent: "mock",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      const events: unknown[] = [];
      const off = session.onEvent((event) => {
        events.push(event);
      });

      await session.prompt([
        { type: "text", text: "Test prompt" },
      ]);

      off();

      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe("Event Retrieval", () => {
    it("should get events for a session", async () => {
      const session = await sdk.createSession({
        agent: "mock",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      await session.prompt([
        { type: "text", text: "Generate some events" },
      ]);

      const page = await sdk.getEvents({
        sessionId: session.id,
        limit: 50,
      });

      expect(page.items).toBeDefined();
      expect(Array.isArray(page.items)).toBe(true);
    });

    it("should paginate events", async () => {
      const session = await sdk.createSession({
        agent: "mock",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // Generate multiple prompts to create more events
      await session.prompt([{ type: "text", text: "Prompt 1" }]);
      await session.prompt([{ type: "text", text: "Prompt 2" }]);
      await session.prompt([{ type: "text", text: "Prompt 3" }]);

      const page1 = await sdk.getEvents({
        sessionId: session.id,
        limit: 5,
      });

      expect(page1.items.length).toBeLessThanOrEqual(5);

      if (page1.nextCursor) {
        const page2 = await sdk.getEvents({
          sessionId: session.id,
          limit: 5,
          cursor: page1.nextCursor,
        });

        expect(page2.items).toBeDefined();
      }
    });
  });
});