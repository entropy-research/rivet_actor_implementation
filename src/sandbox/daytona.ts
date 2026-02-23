/**
 * Daytona Sandbox Provider
 * 
 * Creates and manages Daytona sandboxes with sandbox-agent server running inside.
 * 
 * Based on the official sandbox-agent examples:
 * https://github.com/rivet-dev/sandbox-agent/blob/main/examples/daytona/src/index.ts
 * 
 * Flow:
 * 1. Create Daytona sandbox (no snapshot required)
 * 2. Install sandbox-agent via curl
 * 3. Install agent binaries (claude, codex)
 * 4. Start sandbox-agent server
 * 5. Get signed preview URL
 * 6. Connect via SDK
 */

import { Daytona } from "@daytonaio/sdk";
import { config } from "../config.js";

export interface DaytonaSandbox {
  id: string;
  sandboxAgentUrl: string;
  sandbox: Awaited<ReturnType<Daytona["create"]>>;
}

export interface CreateDaytonaSandboxOptions {
  repo?: string;
  envVars?: Record<string, string>;
  agents?: string[];
}

/**
 * Daytona client wrapper
 */
class DaytonaProvider {
  private client: Daytona | null = null;

  private getClient(): Daytona {
    if (!this.client) {
      if (!config.daytona.apiKey) {
        throw new Error("Daytona API key not configured. Set DAYTONA_API_KEY.");
      }

      this.client = new Daytona({
        apiKey: config.daytona.apiKey,
        target: config.daytona.target as "us" | "eu",
      });
    }
    return this.client;
  }

  /**
   * Create a new Daytona sandbox with sandbox-agent running
   * Uses runtime installation (no snapshot required)
   */
  async createSandbox(options: CreateDaytonaSandboxOptions = {}): Promise<DaytonaSandbox> {
    const client = this.getClient();

    // Build environment variables for the sandbox
    const envVars: Record<string, string> = {
      ...options.envVars,
    };

    // Pass agent API keys to the sandbox
    if (config.agentKeys.anthropic) {
      envVars.ANTHROPIC_API_KEY = config.agentKeys.anthropic;
    }
    if (config.agentKeys.openai) {
      envVars.OPENAI_API_KEY = config.agentKeys.openai;
    }

    console.log("Creating Daytona sandbox...");
    
    // Create sandbox without snapshot - uses default image
    const sandbox = await client.create({ 
      envVars, 
      autoStopInterval: 0,
    });

    console.log(`Sandbox created: ${sandbox.id}`);

    // Install sandbox-agent via curl
    console.log("Installing sandbox-agent...");
    await sandbox.process.executeCommand(
      "curl -fsSL https://releases.rivet.dev/sandbox-agent/0.2.x/install.sh | sh"
    );

    // Install agent binaries
    const agents = options.agents || ["claude"];
    for (const agent of agents) {
      console.log(`Installing agent: ${agent}...`);
      await sandbox.process.executeCommand(`sandbox-agent install-agent ${agent}`);
    }

    // Start sandbox-agent server in background
    console.log("Starting sandbox-agent server...");
    await sandbox.process.executeCommand(
      "nohup sandbox-agent server --no-token --host 0.0.0.0 --port 3000 >/tmp/sandbox-agent.log 2>&1 &"
    );

    // Get signed preview URL for the sandbox-agent port
    // URL is valid for 4 hours
    const previewUrl = await sandbox.getSignedPreviewUrl(3000, 4 * 60 * 60);
    const sandboxAgentUrl = previewUrl.url;

    console.log(`Sandbox agent URL: ${sandboxAgentUrl}`);

    return {
      id: sandbox.id,
      sandboxAgentUrl,
      sandbox,
    };
  }

  /**
   * Wait for sandbox-agent to be healthy
   */
  async waitForHealth(baseUrl: string, timeoutMs: number = 120000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let lastError: unknown;

    while (Date.now() < deadline) {
      try {
        const response = await fetch(`${baseUrl}/v1/health`);
        if (response.ok) {
          const data = await response.json() as { status?: string };
          if (data?.status === "ok") {
            console.log("Sandbox agent is healthy");
            return;
          }
          lastError = new Error(`Unexpected health response: ${JSON.stringify(data)}`);
        } else {
          lastError = new Error(`Health check failed: ${response.status}`);
        }
      } catch (error) {
        lastError = error;
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    throw (lastError ?? new Error("Timed out waiting for sandbox-agent health")) as Error;
  }

  /**
   * Destroy a Daytona sandbox
   */
  async destroySandbox(sandbox: DaytonaSandbox): Promise<void> {
    console.log(`Destroying sandbox: ${sandbox.id}...`);
    await sandbox.sandbox.delete(60);
    console.log("Sandbox destroyed");
  }

  /**
   * Execute a command in a sandbox
   */
  async exec(sandbox: DaytonaSandbox, command: string): Promise<{ result: string }> {
    const response = await sandbox.sandbox.process.executeCommand(command);
    return { result: response.result };
  }
}

// Singleton instance
let daytonaProvider: DaytonaProvider | null = null;

/**
 * Get the Daytona provider instance
 */
export function getDaytonaProvider(): DaytonaProvider {
  if (!daytonaProvider) {
    daytonaProvider = new DaytonaProvider();
  }
  return daytonaProvider;
}

export const daytona = getDaytonaProvider();