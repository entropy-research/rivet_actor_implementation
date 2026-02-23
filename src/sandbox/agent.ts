/**
 * Sandbox Agent SDK Integration
 * 
 * Wraps the sandbox-agent SDK for creating and managing coding agent sessions.
 * 
 * The sandbox-agent server runs inside a Daytona sandbox and provides:
 * - Session management for coding agents (Claude Code, Codex, etc.)
 * - Event streaming for real-time updates
 * - Human-in-the-loop interactions
 */

import { SandboxAgent, type Session, type SessionEvent } from "sandbox-agent";

export type AgentType = "claude" | "codex" | "opencode" | "amp" | "mock";

export interface AgentSessionOptions {
  agent: AgentType;
  cwd?: string;
}

export interface AgentEventHandler {
  (event: SessionEvent): void;
}

/**
 * Wrapper around sandbox-agent SDK session
 */
export class AgentSession {
  private session: Session;
  private eventHandlers: Set<AgentEventHandler> = new Set();
  private unsubscribe: (() => void) | null = null;

  constructor(session: Session) {
    this.session = session;
  }

  get id(): string {
    return this.session.id;
  }

  /**
   * Send a prompt to the agent
   */
  async prompt(content: string): Promise<{ stopReason: string }> {
    // Convert string to ContentBlock array as required by the SDK
    const contentBlocks = [{ type: "text" as const, text: content }];
    const result = await this.session.prompt(contentBlocks);
    return { stopReason: result.stopReason || "end_turn" };
  }

  /**
   * Subscribe to agent events
   */
  onEvent(handler: AgentEventHandler): () => void {
    this.eventHandlers.add(handler);

    // Set up subscription if this is the first handler
    if (!this.unsubscribe) {
      this.unsubscribe = this.session.onEvent((event) => {
        for (const h of this.eventHandlers) {
          h(event);
        }
      });
    }

    // Return unsubscribe function
    return () => {
      this.eventHandlers.delete(handler);
      if (this.eventHandlers.size === 0 && this.unsubscribe) {
        this.unsubscribe();
        this.unsubscribe = null;
      }
    };
  }

  /**
   * End the session
   */
  async end(): Promise<void> {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    // TODO: Call session.end() when available in SDK
  }
}

/**
 * Sandbox Agent client wrapper
 */
export class SandboxAgentClient {
  private sdk: SandboxAgent;

  constructor(sdk: SandboxAgent) {
    this.sdk = sdk;
  }

  /**
   * Create a new agent session
   */
  async createSession(options: AgentSessionOptions): Promise<AgentSession> {
    const session = await this.sdk.createSession({
      agent: options.agent,
      sessionInit: {
        cwd: options.cwd || "/",
        mcpServers: [],
      },
    });

    return new AgentSession(session);
  }

  /**
   * Get events for a session
   */
  async getEvents(sessionId: string, options: { limit?: number; cursor?: string } = {}): Promise<{
    items: SessionEvent[];
    nextCursor?: string;
  }> {
    const page = await this.sdk.getEvents({
      sessionId,
      limit: options.limit || 50,
      cursor: options.cursor,
    });

    return {
      items: page.items,
      nextCursor: page.nextCursor,
    };
  }
}

/**
 * Connect to a sandbox-agent server
 */
export async function connectToSandboxAgent(baseUrl: string, token?: string): Promise<SandboxAgentClient> {
  const sdk = await SandboxAgent.connect({
    baseUrl,
    token,
  });

  return new SandboxAgentClient(sdk);
}

/**
 * Start a local sandbox-agent server (for development)
 */
export async function startLocalSandboxAgent(): Promise<SandboxAgentClient> {
  const sdk = await SandboxAgent.start();
  return new SandboxAgentClient(sdk);
}