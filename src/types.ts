/**
 * Shared types for the Rivet Actor Implementation
 */

// Agent event types from sandbox-agent SDK
export interface AgentEvent {
  type: 
    | "user_message"
    | "agent_response"
    | "thinking"
    | "tool_use"
    | "tool_result"
    | "error"
    | "complete";
  content?: string;
  timestamp: number;
  tool?: string;
  toolInput?: Record<string, unknown>;
  toolOutput?: string;
  path?: string;
  command?: string;
  result?: unknown;
}

// Session status
export type SessionStatus = "pending" | "starting" | "running" | "complete" | "error" | "timeout";

// Integration metadata for self-describing integrations
export interface IntegrationMetadata {
  name: string;
  description: string;
  actions: Record<string, ActionMetadata>;
}

export interface ActionMetadata {
  description: string;
  parameters: Record<string, ParameterMetadata>;
  returns: string;
}

export interface ParameterMetadata {
  type: string;
  description: string;
  required?: boolean;
}

// Workflow metadata
export interface WorkflowMetadata {
  name: string;
  description: string;
  triggers: string[];
  actions: Record<string, ActionMetadata>;
}

// Sandbox types
export interface Sandbox {
  id: string;
  url: string;
  status: "creating" | "running" | "stopped" | "error";
}

export interface SandboxProvider {
  createSandbox(options: CreateSandboxOptions): Promise<Sandbox>;
  destroySandbox(sandboxId: string): Promise<void>;
  checkExists(sandboxId: string): Promise<{ exists: boolean }>;
  exec(sandboxId: string, command: string): Promise<{ stdout: string; stderr: string; exitCode: number }>;
  readFile(sandboxId: string, path: string): Promise<string>;
  writeFile(sandboxId: string, path: string, content: string): Promise<void>;
}

export interface CreateSandboxOptions {
  repo: string;
  snapshot?: string;
  timeout?: number;
}

// Agent session types (sandbox-agent SDK interface)
export interface AgentSession {
  id: string;
  sandboxId: string;
  status: "active" | "completed" | "error";
}

export interface SandboxAgentSDK {
  createSession(sandboxId: string, options: { agent: string }): Promise<AgentSession>;
  postMessage(sessionId: string, message: { message: string }): Promise<void>;
  getEvents(sessionId: string): Promise<AgentEvent[]>;
  endSession(sessionId: string): Promise<void>;
}