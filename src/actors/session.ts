/**
 * Session Actor
 * 
 * Core actor that wraps a coding agent session running in a Daytona sandbox.
 * 
 * Responsibilities:
 * - Create and manage Daytona sandbox
 * - Connect to sandbox-agent server in the sandbox
 * - Create agent sessions and handle prompts
 * - Capture and store agent events (trace)
 * - Broadcast real-time updates to connected clients
 */

import { actor } from "rivetkit";
import { daytona, type DaytonaSandbox } from "../sandbox/daytona.js";
import { connectToSandboxAgent, type SandboxAgentClient, type AgentSession, type AgentType } from "../sandbox/agent.js";
import type { AgentEvent, SessionStatus } from "../types.js";

// Session state
interface SessionState {
  // Configuration
  repo: string;
  author: string;
  agent: AgentType;
  
  // Runtime state
  status: SessionStatus;
  sandboxId: string | null;
  sandboxAgentUrl: string | null;
  agentSessionId: string | null;
  
  // Event trace
  events: AgentEvent[];
  
  // Error info
  error: string | null;
  
  // Timestamps
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

// Session input for creation
interface SessionInput {
  repo: string;
  author: string;
  agent?: AgentType;
}

// Ephemeral variables (not persisted)
interface SessionVars {
  daytonaSandbox: DaytonaSandbox | null;
  sandboxAgentClient: SandboxAgentClient | null;
  agentSession: AgentSession | null;
  eventUnsubscribe: (() => void) | null;
}

export const session = actor({
  // Dynamic state creation from input
  createState: (_c, input: SessionInput): SessionState => ({
    repo: input.repo,
    author: input.author,
    agent: input.agent || "claude",
    status: "pending",
    sandboxId: null,
    sandboxAgentUrl: null,
    agentSessionId: null,
    events: [],
    error: null,
    createdAt: Date.now(),
    startedAt: null,
    completedAt: null,
  }),

  // Ephemeral variables
  vars: {
    daytonaSandbox: null,
    sandboxAgentClient: null,
    agentSession: null,
    eventUnsubscribe: null,
  } as SessionVars,

  // Lifecycle hooks
  onCreate: (c) => {
    console.log(`Session created: ${c.key.join("/")}`);
  },

  onDestroy: (c) => {
    console.log(`Session destroyed: ${c.key.join("/")}`);
    // Cleanup subscriptions
    if (c.vars.eventUnsubscribe) {
      c.vars.eventUnsubscribe();
    }
  },

  // Actions
  actions: {
    /**
     * Get current session status
     */
    getStatus: (c) => ({
      status: c.state.status,
      repo: c.state.repo,
      author: c.state.author,
      agent: c.state.agent,
      sandboxId: c.state.sandboxId,
      agentSessionId: c.state.agentSessionId,
      eventCount: c.state.events.length,
      error: c.state.error,
      createdAt: c.state.createdAt,
      startedAt: c.state.startedAt,
      completedAt: c.state.completedAt,
    }),

    /**
     * Start the session - creates sandbox and agent session
     */
    start: async (c) => {
      if (c.state.status !== "pending") {
        throw new Error(`Cannot start session in ${c.state.status} state`);
      }

      c.state.status = "running";
      c.state.startedAt = Date.now();
      c.broadcast("statusChanged", { status: "running" });

      try {
        // Create Daytona sandbox with sandbox-agent installed
        const sandbox = await daytona.createSandbox({
          agents: [c.state.agent],
        });

        c.vars.daytonaSandbox = sandbox;
        c.state.sandboxId = sandbox.id;
        c.state.sandboxAgentUrl = sandbox.sandboxAgentUrl;

        // Wait for sandbox-agent to be healthy
        console.log("Waiting for sandbox-agent to be healthy...");
        await daytona.waitForHealth(sandbox.sandboxAgentUrl);

        // Connect to sandbox-agent server
        console.log("Connecting to sandbox-agent...");
        const client = await connectToSandboxAgent(sandbox.sandboxAgentUrl);
        c.vars.sandboxAgentClient = client;

        // Create agent session
        console.log("Creating agent session...");
        const agentSession = await client.createSession({
          agent: c.state.agent,
          cwd: "/home/daytona",
        });

        c.vars.agentSession = agentSession;
        c.state.agentSessionId = agentSession.id;

        // Subscribe to events
        c.vars.eventUnsubscribe = agentSession.onEvent((event) => {
          // Store event in trace
          const agentEvent: AgentEvent = {
            type: (event as any).payload?.type || "unknown",
            content: (event as any).payload?.content,
            timestamp: Date.now(),
            tool: (event as any).payload?.tool,
            toolInput: (event as any).payload?.toolInput,
            toolOutput: (event as any).payload?.toolOutput,
          };
          c.state.events.push(agentEvent);

          // Broadcast to connected clients
          c.broadcast("agentEvent", agentEvent);

          // Check for completion
          if ((event as any).payload?.type === "complete") {
            c.state.status = "complete";
            c.state.completedAt = Date.now();
            c.broadcast("statusChanged", { status: "complete" });
          } else if ((event as any).payload?.type === "error") {
            c.state.status = "error";
            c.state.completedAt = Date.now();
            c.broadcast("statusChanged", { status: "error" });
          }
        });

        console.log(`Session started successfully: sandbox=${sandbox.id}, agentSession=${agentSession.id}`);

        return {
          sandboxId: sandbox.id,
          agentSessionId: agentSession.id,
          status: "running",
        };
      } catch (error) {
        c.state.status = "error";
        c.state.error = String(error);
        c.state.completedAt = Date.now();
        c.broadcast("statusChanged", { status: "error", error: String(error) });
        throw error;
      }
    },

    /**
     * Send a prompt to the agent
     */
    prompt: async (c, text: string) => {
      if (c.state.status !== "running") {
        throw new Error(`Cannot send prompt in ${c.state.status} state`);
      }

      if (!c.vars.agentSession) {
        throw new Error("Agent session not initialized");
      }

      // Add user message to trace
      const userEvent: AgentEvent = {
        type: "user_message",
        content: text,
        timestamp: Date.now(),
      };
      c.state.events.push(userEvent);
      c.broadcast("agentEvent", userEvent);

      // Send prompt to agent
      console.log(`Sending prompt to agent: ${text.substring(0, 50)}...`);
      const result = await c.vars.agentSession.prompt(text);

      return {
        stopReason: result.stopReason,
      };
    },

    /**
     * Get the full event trace
     */
    getTrace: (c) => c.state.events,

    /**
     * Poll for new events since a given index
     */
    pollEvents: (c, sinceIndex: number) => ({
      events: c.state.events.slice(sinceIndex),
      nextIndex: c.state.events.length,
    }),

    /**
     * Stop the session
     */
    stop: async (c) => {
      // Cleanup event subscription
      if (c.vars.eventUnsubscribe) {
        c.vars.eventUnsubscribe();
        c.vars.eventUnsubscribe = null;
      }

      // End agent session
      if (c.vars.agentSession) {
        await c.vars.agentSession.end();
        c.vars.agentSession = null;
      }

      // Destroy sandbox
      if (c.vars.daytonaSandbox) {
        await daytona.destroySandbox(c.vars.daytonaSandbox);
        c.vars.daytonaSandbox = null;
      }

      c.state.status = "complete";
      c.state.completedAt = Date.now();
      c.broadcast("statusChanged", { status: "complete" });

      return { stopped: true };
    },
  },
});

export type SessionActor = typeof session;