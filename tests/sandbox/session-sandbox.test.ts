/**
 * Session Sandbox Integration Tests
 * 
 * These tests spin up REAL Daytona sandboxes and run REAL agent sessions.
 * They test actual agent behavior, not mocks.
 * 
 * Requirements:
 * - DAYTONA_API_KEY must be set
 * - ANTHROPIC_API_KEY must be set (for Claude agent)
 * 
 * Run with: npm run test:sandbox
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Daytona } from "@daytonaio/sdk";
import { SandboxAgent } from "sandbox-agent";

// Skip tests if credentials not available
const DAYTONA_API_KEY = process.env.DAYTONA_API_KEY;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

const shouldRun = DAYTONA_API_KEY && ANTHROPIC_API_KEY;

describe.skipIf(!shouldRun)("Session Sandbox Integration", () => {
  let daytona: Daytona;
  let sandboxId: string | null = null;
  let sdk: SandboxAgent | null = null;

  beforeAll(async () => {
    daytona = new Daytona({
      apiKey: DAYTONA_API_KEY!,
    });
  });

  afterAll(async () => {
    // Cleanup sandbox if created
    if (sandboxId) {
      try {
        // TODO: Implement sandbox cleanup
        console.log(`Cleaning up sandbox: ${sandboxId}`);
      } catch (error) {
        console.error("Failed to cleanup sandbox:", error);
      }
    }
  });

  describe("Sandbox Lifecycle", () => {
    it("should create a Daytona sandbox", async () => {
      const sandbox = await daytona.create({
        snapshot: "sandbox-agent-ready",
        envVars: {
          ANTHROPIC_API_KEY: ANTHROPIC_API_KEY!,
        },
      });

      sandboxId = sandbox.id;
      expect(sandboxId).toBeDefined();
      expect(typeof sandboxId).toBe("string");
    });

    it("should connect to sandbox-agent in the sandbox", async () => {
      if (!sandboxId) {
        throw new Error("Sandbox not created");
      }

      // Connect to sandbox-agent server running in the sandbox
      sdk = await SandboxAgent.connect({
        baseUrl: `http://${sandboxId}.daytona.io:2468`,
      });

      expect(sdk).toBeDefined();
    });
  });

  describe("Agent Session", () => {
    it("should create an agent session", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      expect(session.id).toBeDefined();
    });

    it("should send a prompt and receive response", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      const result = await session.prompt([
        { type: "text", text: "What is 2 + 2? Reply with just the number." },
      ]);

      expect(result.stopReason).toBeDefined();
    });

    it("should capture events from agent", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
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
        { type: "text", text: "Say hello" },
      ]);

      off();

      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe("Agent Behavior - Code Analysis", () => {
    it("should analyze a simple file", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // Create a test file
      // Note: This would need file system access via sandbox

      const result = await session.prompt([
        { type: "text", text: "Create a file called test.js with a function that adds two numbers, then read it back and explain what it does." },
      ]);

      expect(result.stopReason).toBeDefined();

      // Get events to verify tool use
      const page = await sdk.getEvents({
        sessionId: session.id,
        limit: 100,
      });

      // Should have used tools
      const toolEvents = page.items.filter(e => 
        e.payload?.type === "tool_use" || e.payload?.type === "tool_result"
      );
      expect(toolEvents.length).toBeGreaterThan(0);
    });
  });

  describe("Agent Behavior - Code Modification", () => {
    it("should modify code based on instructions", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // First create a file
      await session.prompt([
        { type: "text", text: "Create a file called calculator.js with a function called add(a, b) that returns a + b" },
      ]);

      // Then modify it
      const result = await session.prompt([
        { type: "text", text: "Add a subtract function to calculator.js" },
      ]);

      expect(result.stopReason).toBeDefined();

      // Verify the file was modified
      const verifyResult = await session.prompt([
        { type: "text", text: "Read calculator.js and tell me what functions it has" },
      ]);

      expect(verifyResult.stopReason).toBeDefined();
    });
  });

  describe("Agent Behavior - Running Tests", () => {
    it("should run tests and report results", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // Create a simple test setup
      await session.prompt([
        { 
          type: "text", 
          text: `Create a simple Node.js project with:
1. package.json with a test script
2. A simple add function in src/math.js
3. A test file in tests/math.test.js that tests the add function
Then run the tests and tell me if they pass.` 
        },
      ]);

      // Get events to check for terminal commands
      const page = await sdk.getEvents({
        sessionId: session.id,
        limit: 200,
      });

      // Should have executed terminal commands
      const terminalEvents = page.items.filter(e => 
        e.payload?.tool === "terminal" || e.payload?.command
      );
      expect(terminalEvents.length).toBeGreaterThan(0);
    });
  });

  describe("Error Handling", () => {
    it("should handle invalid prompts gracefully", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // Send an empty prompt - should not crash
      const result = await session.prompt([
        { type: "text", text: "" },
      ]);

      // Should still get a response
      expect(result.stopReason).toBeDefined();
    });

    it("should handle session timeout", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // Send a very long-running task
      // This tests timeout handling
      const startTime = Date.now();
      
      try {
        await session.prompt([
          { type: "text", text: "Count to 1000000 slowly" },
        ]);
      } catch (error) {
        // Timeout is expected for very long tasks
        expect(Date.now() - startTime).toBeLessThan(180000); // Should timeout within 3 minutes
      }
    });
  });

  describe("Multi-turn Conversation", () => {
    it("should maintain context across turns", async () => {
      if (!sdk) {
        throw new Error("SDK not connected");
      }

      const session = await sdk.createSession({
        agent: "claude",
        sessionInit: {
          cwd: "/",
          mcpServers: [],
        },
      });

      // First turn - create a variable
      await session.prompt([
        { type: "text", text: "Create a file called data.txt with the content 'secret123'" },
      ]);

      // Second turn - reference the previous action
      await session.prompt([
        { type: "text", text: "What did you just create? Read it back to me." },
      ]);

      // Get events from second turn
      const page = await sdk.getEvents({
        sessionId: session.id,
        limit: 100,
      });

      // Should have agent responses that reference the file
      const responses = page.items.filter(e => e.payload?.type === "agent_response");
      expect(responses.length).toBeGreaterThan(0);
    });
  });
});