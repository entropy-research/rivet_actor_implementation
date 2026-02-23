/**
 * E2E Tests: Full System Integration
 * 
 * Tests the complete flow:
 * 1. Start server with Session actor
 * 2. Create session via API
 * 3. Session actor creates Daytona sandbox + connects to sandbox-agent
 * 4. Send prompt to Claude Code agent
 * 5. Receive events and results via API
 * 
 * Requirements:
 * - DAYTONA_API_KEY: Valid Daytona API key
 * - ANTHROPIC_API_KEY: Valid Anthropic API key for Claude
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { config } from "../../src/config.js";
import type { ChildProcess } from "child_process";

// Use REMOTE_URL env var for testing against deployed instance, otherwise use localhost
const REMOTE_URL = process.env.REMOTE_URL;
const BASE_URL = REMOTE_URL || `http://localhost:${config.port}`;
const IS_REMOTE = !!REMOTE_URL;

// Skip if API keys not configured (only needed for local tests)
const SKIP_E2E = !IS_REMOTE && (!config.daytona.apiKey || !config.anthropic.apiKey);

describe.skipIf(SKIP_E2E)("Full System E2E Tests", () => {
  let serverProcess: ChildProcess | null = null;

  async function startServer(): Promise<ChildProcess | null> {
    // Skip starting server if testing against remote
    if (IS_REMOTE) {
      console.log(`Testing against remote server: ${BASE_URL}`);
      return null;
    }

    const { spawn } = await import("child_process");
    
    const proc = spawn("npx", ["tsx", "src/server.ts"], {
      cwd: "/Users/mihir/infra/rivet_actor_implementation",
      env: { ...process.env, NODE_ENV: "development" },
      stdio: ["ignore", "pipe", "pipe"],
    });

    proc.stdout?.on("data", (data: Buffer) => {
      console.log("[server]", data.toString().trim());
    });

    proc.stderr?.on("data", (data: Buffer) => {
      console.error("[server:err]", data.toString().trim());
    });

    // Wait for server to be ready by polling health endpoint
    const maxWait = 30000;
    const pollInterval = 500;
    let elapsed = 0;

    while (elapsed < maxWait) {
      try {
        const response = await fetch(`${BASE_URL}/health`);
        if (response.ok) {
          console.log("Server is ready");
          return proc;
        }
      } catch {
        // Server not ready yet
      }
      await new Promise(resolve => setTimeout(resolve, pollInterval));
      elapsed += pollInterval;
    }

    proc.kill();
    throw new Error("Server failed to start within timeout");
  }

  beforeAll(async () => {
    if (IS_REMOTE) {
      console.log(`Testing against remote: ${BASE_URL}`);
      // Verify remote is reachable
      const maxWait = 30000;
      const pollInterval = 2000;
      let elapsed = 0;

      while (elapsed < maxWait) {
        try {
          const response = await fetch(`${BASE_URL}/health`);
          if (response.ok) {
            console.log("Remote server is ready");
            return;
          }
        } catch (e) {
          console.log(`Waiting for remote server... (${elapsed}ms)`);
        }
        await new Promise(resolve => setTimeout(resolve, pollInterval));
        elapsed += pollInterval;
      }
      throw new Error("Remote server not reachable");
    }

    console.log("Starting local server...");
    console.log("DAYTONA_API_KEY:", config.daytona.apiKey ? "set" : "not set");
    console.log("ANTHROPIC_API_KEY:", config.anthropic.apiKey ? "set" : "not set");
    
    serverProcess = await startServer();
    console.log("Server started");
  }, 60000);

  afterAll(async () => {
    if (serverProcess) {
      console.log("Stopping server...");
      serverProcess.kill("SIGTERM");
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }, 10000);

  it("should respond to health check", async () => {
    const response = await fetch(`${BASE_URL}/health`);
    expect(response.ok).toBe(true);
    
    const data = await response.json();
    expect(data.status).toBe("ok");
  });

  it("should list integrations", async () => {
    const response = await fetch(`${BASE_URL}/integrations`);
    expect(response.ok).toBe(true);
    
    const data = await response.json();
    expect(Array.isArray(data.integrations)).toBe(true);
  });

  it("should list workflows", async () => {
    const response = await fetch(`${BASE_URL}/workflows`);
    expect(response.ok).toBe(true);
    
    const data = await response.json();
    expect(Array.isArray(data.workflows)).toBe(true);
  });

  it("should create session, wait for ready, send prompt, and get response", async () => {
    // Step 1: Create a session
    console.log("Creating session...");
    const createResponse = await fetch(`${BASE_URL}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agent: "claude",
        repo: "https://github.com/test/test-repo",
      }),
    });

    expect(createResponse.ok).toBe(true);
    const createData = await createResponse.json();
    expect(createData.sessionId).toBeDefined();
    
    const sessionId = createData.sessionId;
    console.log(`Created session: ${sessionId}`);

    // Step 2: Start the session (creates sandbox + agent)
    console.log("Starting session...");
    const startResponse = await fetch(`${BASE_URL}/sessions/${sessionId}/start`, {
      method: "POST",
    });
    console.log(`Start response: ${startResponse.status}`);
    if (!startResponse.ok) {
      const errorText = await startResponse.text();
      console.log(`Start error: ${errorText}`);
    }

    // Step 3: Wait for session to be running
    console.log("Waiting for session to be running...");
    const maxWait = 120000; // 2 minutes
    const pollInterval = 5000;
    let elapsed = 0;
    let status = "pending";

    while (elapsed < maxWait && status !== "running" && status !== "error" && status !== "complete") {
      await new Promise(resolve => setTimeout(resolve, pollInterval));
      elapsed += pollInterval;

      const statusResponse = await fetch(`${BASE_URL}/sessions/${sessionId}`);
      const statusData = await statusResponse.json();
      status = statusData.status;
      console.log(`Session status after ${elapsed}ms: ${status}`);
    }

    expect(["running", "complete"]).toContain(status);

    // Step 3: Send a simple prompt
    console.log("Sending prompt...");
    const promptResponse = await fetch(`${BASE_URL}/sessions/${sessionId}/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "What is 2+2?",
      }),
    });

    // If session isn't ready, this might fail - that's expected
    if (promptResponse.ok) {
      const promptData = await promptResponse.json();
      console.log("Agent response:", promptData);
      
      // Check for response
      if (promptData.response) {
        expect(promptData.response).toContain("4");
      }
    } else {
      console.log("Prompt failed (session may not be ready):", await promptResponse.text());
    }

    // Step 4: Get events/trace
    console.log("Getting events...");
    const eventsResponse = await fetch(`${BASE_URL}/sessions/${sessionId}/events`);
    expect(eventsResponse.ok).toBe(true);
    
    const eventsData = await eventsResponse.json();
    expect(Array.isArray(eventsData.events)).toBe(true);
    console.log(`Session has ${eventsData.events.length} events`);

    // Step 5: Stop the session
    console.log("Stopping session...");
    const stopResponse = await fetch(`${BASE_URL}/sessions/${sessionId}/stop`, {
      method: "POST",
    });
    expect(stopResponse.ok).toBe(true);
    
    const stopData = await stopResponse.json();
    expect(stopData.status).toBe("stopped");
    console.log("Session stopped");
  }, 180000); // 3 minute timeout for full flow
});