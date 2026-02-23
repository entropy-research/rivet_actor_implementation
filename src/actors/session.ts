/**
 * Session Actor
 * 
 * Core actor that wraps a coding agent session running in a Daytona sandbox.
 * Uses RivetSessionPersistDriver for automatic event persistence and session restoration.
 * 
 * Responsibilities:
 * - Create and manage Daytona sandbox
 * - Connect to sandbox-agent server in the sandbox
 * - Create/restore agent sessions with automatic persistence
 * - Capture and store agent events (trace) via RivetSessionPersistDriver
 * - Broadcast real-time updates to connected clients
 */

import { actor } from "rivetkit";
import { SandboxAgent, type Session } from "sandbox-agent";
import { RivetSessionPersistDriver, type RivetPersistState } from "@sandbox-agent/persist-rivet";
import { daytona, type DaytonaSandbox } from "../sandbox/daytona.js";
import type { SessionStatus } from "../types.js";

export type AgentType = "claude" | "codex" | "opencode" | "amp" | "mock";

// Workspace setup types - how to initialize the sandbox workspace
export type WorkspaceSetup =
  | { type: "git"; repo: string; branch?: string; installationId?: number }
  | { type: "files"; files: { path: string; content: string }[] }
  | { type: "tar"; tarUrl: string }
  | { type: "empty" };

// Session state - extends RivetPersistState for automatic event persistence
// RivetPersistState adds _sandboxAgentPersist: { sessions, events }
interface SessionState extends RivetPersistState {
  // Configuration
  author: string;
  agent: AgentType;
  workspace: WorkspaceSetup | null;
  
  // Runtime state
  status: SessionStatus;
  sandboxId: string | null;
  sandboxAgentUrl: string | null;
  workingDirectory: string;
  
  // Error info
  error: string | null;
  
  // Timestamps
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

// Session input for creation
interface SessionInput {
  author: string;
  agent?: AgentType;
  workspace?: WorkspaceSetup;
}

// Ephemeral variables (not persisted)
interface SessionVars {
  daytonaSandbox: DaytonaSandbox | null;
  sdk: SandboxAgent | null;
  session: Session | null;
  persist: RivetSessionPersistDriver | null;
  eventUnsubscribe: (() => void) | null;
}

/**
 * Helper to do the heavy start work in the background
 * This includes: creating sandbox, setting up workspace, connecting to agent
 */
async function doStartWork(c: any): Promise<void> {
  try {
    // Create Daytona sandbox with sandbox-agent installed
    console.log("Creating Daytona sandbox...");
    const sandbox = await daytona.createSandbox({
      agents: [c.state.agent],
    });

    c.vars.daytonaSandbox = sandbox;
    c.state.sandboxId = sandbox.id;
    c.state.sandboxAgentUrl = sandbox.sandboxAgentUrl;

    // Set up workspace based on configuration
    if (c.state.workspace) {
      console.log(`Setting up workspace: ${c.state.workspace.type}`);
      await setupWorkspace(sandbox, c.state.workspace);
    }

    // Wait for sandbox-agent to be healthy
    console.log("Waiting for sandbox-agent to be healthy...");
    await daytona.waitForHealth(sandbox.sandboxAgentUrl);

    // Create persist driver for automatic event persistence
    console.log("Creating RivetSessionPersistDriver...");
    const persist = new RivetSessionPersistDriver(
      { state: c.state as unknown as Record<string, unknown> }
    );
    c.vars.persist = persist;

    // Connect to sandbox-agent server with persistence
    console.log("Connecting to sandbox-agent with persistence...");
    const sdk = await SandboxAgent.connect({
      baseUrl: sandbox.sandboxAgentUrl,
      persist,
    });
    c.vars.sdk = sdk;

    // Create or resume agent session (persistence handles restoration)
    console.log("Creating/resuming agent session...");
    const session = await sdk.resumeOrCreateSession({
      id: "default",
      agent: c.state.agent,
      sessionInit: {
        cwd: c.state.workingDirectory,
        mcpServers: [],
      },
    });
    c.vars.session = session;

    // Subscribe to events for real-time broadcasting
    c.vars.eventUnsubscribe = session.onEvent((event: any) => {
      // Events are automatically persisted by RivetSessionPersistDriver
      // Just broadcast to connected clients
      c.broadcast("agentEvent", {
        type: event.payload?.type || "unknown",
        content: event.payload?.content,
        timestamp: Date.now(),
        tool: event.payload?.tool,
        toolInput: event.payload?.toolInput,
        toolOutput: event.payload?.toolOutput,
      });
    });

    // Update status to running
    c.state.status = "running";
    c.broadcast("statusChanged", { status: "running" });

    console.log(`Session started successfully: sandbox=${sandbox.id}, session=${session.id}`);
  } catch (error) {
    console.error(`Failed to start session: ${error}`);
    c.state.status = "error";
    c.state.error = String(error);
    c.state.completedAt = Date.now();
    c.broadcast("statusChanged", { status: "error", error: String(error) });
  }
}

/**
 * Helper to reconnect to sandbox and restore session after actor wake
 * This is called lazily when an action needs the session
 */
async function ensureConnected(c: any): Promise<void> {
  // Already connected
  if (c.vars.session && c.vars.sdk) {
    return;
  }

  // Can only reconnect if we have a sandbox URL and status is running
  if (c.state.status !== "running" || !c.state.sandboxAgentUrl) {
    return;
  }

  console.log(`Reconnecting to sandbox after wake: ${c.state.sandboxAgentUrl}`);

  try {
    // Check if sandbox is still healthy
    await daytona.waitForHealth(c.state.sandboxAgentUrl, 5000); // 5s timeout for reconnect

    // Create persist driver
    const persist = new RivetSessionPersistDriver(
      { state: c.state as unknown as Record<string, unknown> }
    );
    c.vars.persist = persist;

    // Reconnect to sandbox-agent
    const sdk = await SandboxAgent.connect({
      baseUrl: c.state.sandboxAgentUrl,
      persist,
    });
    c.vars.sdk = sdk;

    // Resume existing session (or create new if sandbox session was lost)
    const session = await sdk.resumeOrCreateSession({
      id: "default",
      agent: c.state.agent,
      sessionInit: {
        cwd: c.state.workingDirectory,
        mcpServers: [],
      },
    });
    c.vars.session = session;

    // Re-subscribe to events
    c.vars.eventUnsubscribe = session.onEvent((event: any) => {
      c.broadcast("agentEvent", {
        type: event.payload?.type || "unknown",
        content: event.payload?.content,
        timestamp: Date.now(),
        tool: event.payload?.tool,
        toolInput: event.payload?.toolInput,
        toolOutput: event.payload?.toolOutput,
      });
    });

    console.log(`Successfully reconnected to session: ${session.id}`);
  } catch (error) {
    console.error(`Failed to reconnect to sandbox: ${error}`);
    // Mark session as error if sandbox is unreachable
    c.state.status = "error";
    c.state.error = `Sandbox unreachable after wake: ${error}`;
    c.state.completedAt = Date.now();
    c.broadcast("statusChanged", { status: "error", error: c.state.error });
    throw new Error(`Failed to reconnect: ${error}`);
  }
}

/**
 * Set up the workspace in the sandbox based on configuration
 */
async function setupWorkspace(sandbox: DaytonaSandbox, workspace: WorkspaceSetup): Promise<void> {
  const instance = sandbox.sandbox; // The actual Daytona sandbox instance
  
  switch (workspace.type) {
    case "git": {
      console.log(`Cloning git repo: ${workspace.repo}`);
      
      // Build clone URL
      const repoUrl = workspace.repo.startsWith("http") 
        ? workspace.repo 
        : `https://github.com/${workspace.repo}.git`;
      
      // Clone the repository
      // If installationId is provided, we'd need to get a token from GitHub integration
      // For now, support public repos and repos with token passed directly
      if (workspace.installationId) {
        // TODO: Get token from GitHub integration actor
        // const github = c.client().github.get([String(workspace.installationId)]);
        // const { token } = await github.getAccessToken();
        console.log(`Note: installationId provided but GitHub integration not yet implemented. Attempting public clone.`);
      }
      
      await instance.git.clone(
        repoUrl,
        "/workspace",
        workspace.branch,
        undefined, // commitId
        undefined, // username - would be "x-access-token" for GitHub
        undefined  // password - would be the token
      );
      
      console.log(`Successfully cloned ${workspace.repo} to /workspace`);
      break;
    }
    
    case "files": {
      console.log(`Uploading ${workspace.files.length} files to sandbox`);
      
      // Upload each file
      for (const file of workspace.files) {
        const buffer = Buffer.from(file.content, "utf-8");
        await instance.fs.uploadFile(buffer, file.path);
      }
      
      console.log(`Successfully uploaded ${workspace.files.length} files`);
      break;
    }
    
    case "tar": {
      console.log(`Downloading and extracting tar from: ${workspace.tarUrl}`);
      
      // Download the tar file
      const response = await fetch(workspace.tarUrl);
      if (!response.ok) {
        throw new Error(`Failed to download tar: ${response.statusText}`);
      }
      
      const tarBuffer = Buffer.from(await response.arrayBuffer());
      
      // Upload and extract - Daytona doesn't have direct tar support,
      // so we upload the tar and extract via command
      await instance.fs.uploadFile(tarBuffer, "/tmp/workspace.tar");
      await instance.process.executeCommand(
        "mkdir -p /workspace && tar -xf /tmp/workspace.tar -C /workspace",
        "/tmp"
      );
      
      console.log(`Successfully extracted tar to /workspace`);
      break;
    }
    
    case "empty": {
      console.log("Empty workspace - no setup needed");
      break;
    }
    
    default: {
      const _exhaustive: never = workspace;
      throw new Error(`Unknown workspace type: ${(_exhaustive as any).type}`);
    }
  }
}

export const session = actor({
  // Dynamic state creation from input
  createState: (_c, input: SessionInput): SessionState => {
    // Determine working directory based on workspace type
    let workingDirectory = "/home/daytona";
    if (input.workspace?.type === "git") {
      // Git repos are cloned to /workspace
      workingDirectory = "/workspace";
    }
    
    return {
      author: input.author,
      agent: input.agent || "claude",
      workspace: input.workspace || null,
      status: "pending",
      sandboxId: null,
      sandboxAgentUrl: null,
      workingDirectory,
      error: null,
      createdAt: Date.now(),
      startedAt: null,
      completedAt: null,
      // RivetPersistState field - initialized empty, driver will populate
      _sandboxAgentPersist: {
        sessions: {},
        events: {},
      },
    };
  },

  // Ephemeral variables
  vars: {
    daytonaSandbox: null,
    sdk: null,
    session: null,
    persist: null,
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

  onSleep: async (c) => {
    console.log(`Session sleeping: ${c.key.join("/")}`);
    // Cleanup subscriptions before sleep
    if (c.vars.eventUnsubscribe) {
      c.vars.eventUnsubscribe();
      c.vars.eventUnsubscribe = null;
    }
    // Dispose SDK
    if (c.vars.sdk) {
      await c.vars.sdk.dispose();
      c.vars.sdk = null;
    }
    // Clear session reference (will be restored on wake via ensureConnected)
    c.vars.session = null;
    c.vars.persist = null;
  },

  // Actions
  actions: {
    /**
     * Get current session status
     */
    getStatus: (c) => {
      // Get event count from persisted state
      const persistData = c.state._sandboxAgentPersist;
      const allEvents = Object.values(persistData?.events || {}).flat();
      const eventCount = allEvents.length;
      
      return {
        status: c.state.status,
        workspace: c.state.workspace,
        author: c.state.author,
        agent: c.state.agent,
        sandboxId: c.state.sandboxId,
        workingDirectory: c.state.workingDirectory,
        agentSessionId: c.vars.session?.id || null,
        eventCount,
        error: c.state.error,
        createdAt: c.state.createdAt,
        startedAt: c.state.startedAt,
        completedAt: c.state.completedAt,
      };
    },

    /**
     * Start the session - kicks off sandbox creation and agent startup in background
     * Returns immediately with status "starting", client should poll for "running" status
     */
    start: (c) => {
      if (c.state.status !== "pending") {
        throw new Error(`Cannot start session in ${c.state.status} state`);
      }

      // Update status to starting immediately
      c.state.status = "starting";
      c.state.startedAt = Date.now();
      c.broadcast("statusChanged", { status: "starting" });

      // Kick off the heavy work in background (no await - non-blocking)
      // doStartWork will update status to "running" on success or "error" on failure
      doStartWork(c);

      // Return immediately
      return {
        status: "starting",
        message: "Session startup initiated. Poll status for updates.",
      };
    },

    /**
     * Send a prompt to the agent
     */
    prompt: async (c, text: string) => {
      if (c.state.status !== "running") {
        throw new Error(`Cannot send prompt in ${c.state.status} state`);
      }

      // Ensure we're connected (handles reconnection after actor wake)
      await ensureConnected(c);

      if (!c.vars.session) {
        throw new Error("Agent session not initialized - reconnection may have failed");
      }

      // Send prompt to agent
      console.log(`Sending prompt to agent: ${text.substring(0, 50)}...`);
      const result = await c.vars.session.prompt([{ type: "text", text }]);

      // Update status based on result
      // StopReason can be: "end_turn", "max_tokens", "tool_use", etc.
      // Handle any error-like stop reasons
      const stopReason = result.stopReason;
      if (stopReason && String(stopReason).toLowerCase().includes("error")) {
        c.state.status = "error";
        c.state.completedAt = Date.now();
        c.broadcast("statusChanged", { status: "error" });
      }

      return {
        stopReason: stopReason,
      };
    },

    /**
     * Get the full event trace
     */
    getTrace: (c) => {
      // Events are stored in state._sandboxAgentPersist.events by RivetSessionPersistDriver
      // Events are keyed by session ID
      const persistData = c.state._sandboxAgentPersist;
      const allEvents = Object.values(persistData?.events || {}).flat();
      return allEvents;
    },

    /**
     * Poll for new events since a given index
     */
    pollEvents: (c, sinceIndex: number) => {
      const persistData = c.state._sandboxAgentPersist;
      const allEvents = Object.values(persistData?.events || {}).flat();
      return {
        events: allEvents.slice(sinceIndex),
        nextIndex: allEvents.length,
      };
    },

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
      if (c.vars.session) {
        // TODO: Call session.end() when available in SDK
        c.vars.session = null;
      }

      // Dispose SDK
      if (c.vars.sdk) {
        await c.vars.sdk.dispose();
        c.vars.sdk = null;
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