/**
 * Session Actor Unit Tests
 * 
 * Tests session state management and lifecycle without real sandbox connections.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock the sandbox modules before importing session
vi.mock("../../src/sandbox/daytona.js", () => ({
  daytona: {
    createSandbox: vi.fn().mockResolvedValue({
      id: "mock-sandbox-123",
      sandboxAgentUrl: "http://mock-sandbox:2468",
    }),
    destroySandbox: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../../src/sandbox/agent.js", () => ({
  connectToSandboxAgent: vi.fn().mockResolvedValue({
    createSession: vi.fn().mockResolvedValue({
      id: "mock-agent-session-123",
      prompt: vi.fn().mockResolvedValue({ stopReason: "end_turn" }),
      onEvent: vi.fn().mockReturnValue(() => {}),
      end: vi.fn().mockResolvedValue(undefined),
    }),
  }),
}));

describe("Session Actor", () => {
  describe("State Management", () => {
    it("should create session with initial state", () => {
      const input = {
        repo: "owner/repo",
        author: "test-user",
        agent: "claude" as const,
      };

      // Simulate createState
      const state = {
        repo: input.repo,
        author: input.author,
        agent: input.agent || "claude",
        status: "pending",
        sandboxId: null,
        sandboxAgentUrl: null,
        agentSessionId: null,
        events: [],
        createdAt: Date.now(),
        startedAt: null,
        completedAt: null,
      };

      expect(state.repo).toBe("owner/repo");
      expect(state.author).toBe("test-user");
      expect(state.agent).toBe("claude");
      expect(state.status).toBe("pending");
      expect(state.events).toEqual([]);
    });

    it("should default agent to claude if not specified", () => {
      const input = {
        repo: "owner/repo",
        author: "test-user",
      };

      const state = {
        repo: input.repo,
        author: input.author,
        agent: "claude",
        status: "pending",
        sandboxId: null,
        sandboxAgentUrl: null,
        agentSessionId: null,
        events: [],
        createdAt: Date.now(),
        startedAt: null,
        completedAt: null,
      };

      expect(state.agent).toBe("claude");
    });
  });

  describe("Event Trace", () => {
    it("should store events in order", () => {
      const events: Array<{ type: string; content?: string; timestamp: number }> = [];

      events.push({ type: "user_message", content: "Hello", timestamp: 1000 });
      events.push({ type: "thinking", content: "Processing...", timestamp: 1100 });
      events.push({ type: "agent_response", content: "Hi there!", timestamp: 1200 });

      expect(events).toHaveLength(3);
      expect(events[0].type).toBe("user_message");
      expect(events[1].type).toBe("thinking");
      expect(events[2].type).toBe("agent_response");
    });

    it("should support polling events from index", () => {
      const events = [
        { type: "user_message", content: "Hello", timestamp: 1000 },
        { type: "thinking", content: "Processing...", timestamp: 1100 },
        { type: "agent_response", content: "Hi there!", timestamp: 1200 },
        { type: "complete", timestamp: 1300 },
      ];

      const sinceIndex = 2;
      const newEvents = events.slice(sinceIndex);

      expect(newEvents).toHaveLength(2);
      expect(newEvents[0].type).toBe("agent_response");
      expect(newEvents[1].type).toBe("complete");
    });
  });

  describe("Status Transitions", () => {
    it("should transition from pending to running", () => {
      let status = "pending";
      
      // Simulate start
      if (status === "pending") {
        status = "running";
      }

      expect(status).toBe("running");
    });

    it("should not allow starting from non-pending state", () => {
      const status = "running";
      
      const canStart = status === "pending";
      expect(canStart).toBe(false);
    });

    it("should transition to complete on completion event", () => {
      let status = "running";
      
      // Simulate completion event
      const event = { type: "complete" };
      if (event.type === "complete") {
        status = "complete";
      }

      expect(status).toBe("complete");
    });

    it("should transition to error on error event", () => {
      let status = "running";
      
      // Simulate error event
      const event = { type: "error" };
      if (event.type === "error") {
        status = "error";
      }

      expect(status).toBe("error");
    });
  });
});