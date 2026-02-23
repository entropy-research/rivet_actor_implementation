/**
 * Main Server
 * 
 * Hono server that exposes the Rivet actor API and custom endpoints.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { serve } from "@hono/node-server";
import { registry } from "./registry.js";
import { config } from "./config.js";
import { createClient } from "rivetkit/client";

// Create Hono app
const app = new Hono();

// Middleware
app.use("*", logger());
app.use("*", cors());

// Health check
app.get("/health", (c) => {
  return c.json({ 
    status: "ok", 
    timestamp: Date.now(),
    version: "0.1.0",
  });
});

// Rivet actor API
app.all("/api/rivet/*", (c) => registry.handler(c.req.raw));

// Create typed client for internal use
const client = createClient<typeof registry>();

// Custom API endpoints

/**
 * List all sessions
 * GET /sessions
 */
app.get("/sessions", async (c) => {
  // Query sessions via Rivet Manager API
  // This uses the built-in actor listing capability
  try {
    const response = await fetch(`${config.rivet.endpoint}/actors?tags_json={"type":"session"}`);
    const data = await response.json();
    return c.json(data);
  } catch (error) {
    return c.json({ sessions: [] });
  }
});

/**
 * Create a new session
 * POST /sessions
 * 
 * Body:
 * - author: string (required)
 * - agent?: "claude" | "codex" | "opencode" | "amp" | "mock" (default: "claude")
 * - workspace?: WorkspaceSetup (optional)
 *   - { type: "git", repo: string, branch?: string, installationId?: number }
 *   - { type: "files", files: { path: string, content: string }[] }
 *   - { type: "tar", tarUrl: string }
 *   - { type: "empty" }
 */
app.post("/sessions", async (c) => {
  const body = await c.req.json();
  const { author, agent, workspace } = body;

  if (!author) {
    return c.json({ error: "author is required" }, 400);
  }

  const id = `session-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

  try {
    const sessionActor = client.session.getOrCreate([id], {
      createWithInput: { 
        author,
        agent: agent || "claude",
        workspace: workspace || undefined,
      },
    });

    const status = await sessionActor.getStatus();
    return c.json({ sessionId: id, ...status });
  } catch (error) {
    return c.json({ 
      sessionId: id, 
      status: "creating",
      error: String(error) 
    });
  }
});

/**
 * Get session status
 * GET /sessions/:id
 */
app.get("/sessions/:id", async (c) => {
  const id = c.req.param("id");

  try {
    const sessionActor = client.session.get([id]);
    const status = await sessionActor.getStatus();
    return c.json({ id, ...status });
  } catch (error) {
    return c.json({ id, status: "not_found", error: "Session not found" }, 404);
  }
});

/**
 * Start a session
 * POST /sessions/:id/start
 */
app.post("/sessions/:id/start", async (c) => {
  const id = c.req.param("id");

  try {
    const sessionActor = client.session.get([id]);
    const result = await sessionActor.start();
    return c.json(result);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

/**
 * Send prompt to session
 * POST /sessions/:id/prompt
 */
app.post("/sessions/:id/prompt", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const text = body.text || body.prompt; // Accept both 'text' and 'prompt'

  if (!text) {
    return c.json({ error: "text or prompt is required" }, 400);
  }

  try {
    const sessionActor = client.session.get([id]);
    const result = await sessionActor.prompt(text);
    return c.json(result);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

/**
 * Get session events/trace
 * GET /sessions/:id/events
 */
app.get("/sessions/:id/events", async (c) => {
  const id = c.req.param("id");

  try {
    const sessionActor = client.session.get([id]);
    const trace = await sessionActor.getTrace();
    return c.json({ events: trace });
  } catch (error) {
    return c.json({ events: [] }, 404);
  }
});

/**
 * Get session trace (alias for events)
 * GET /sessions/:id/trace
 */
app.get("/sessions/:id/trace", async (c) => {
  const id = c.req.param("id");

  try {
    const sessionActor = client.session.get([id]);
    const trace = await sessionActor.getTrace();
    return c.json({ events: trace });
  } catch (error) {
    return c.json({ events: [] }, 404);
  }
});

/**
 * Stop a session
 * POST /sessions/:id/stop
 */
app.post("/sessions/:id/stop", async (c) => {
  const id = c.req.param("id");

  try {
    const sessionActor = client.session.get([id]);
    const result = await sessionActor.stop();
    return c.json({ status: "stopped", ...result });
  } catch (error) {
    return c.json({ status: "stopped", error: String(error) });
  }
});

// Integration Registry endpoints

/**
 * List integrations
 * GET /integrations
 */
app.get("/integrations", async (c) => {
  try {
    const registryActor = client.integrationRegistry.getOrCreate(["global"]);
    const list = await registryActor.list();
    return c.json({ integrations: list });
  } catch (error) {
    return c.json({ integrations: [] });
  }
});

/**
 * Describe an integration
 * GET /integrations/:name
 */
app.get("/integrations/:name", async (c) => {
  const name = c.req.param("name");

  try {
    const registryActor = client.integrationRegistry.getOrCreate(["global"]);
    const metadata = await registryActor.describe(name);
    if (!metadata) {
      return c.json({ error: "Integration not found" }, 404);
    }
    return c.json(metadata);
  } catch (error) {
    return c.json({ error: "Integration not found" }, 404);
  }
});

// Workflow Registry endpoints

/**
 * List workflows
 * GET /workflows
 */
app.get("/workflows", async (c) => {
  try {
    const registryActor = client.workflowRegistry.getOrCreate(["global"]);
    const list = await registryActor.list();
    return c.json({ workflows: list });
  } catch (error) {
    return c.json({ workflows: [] });
  }
});

/**
 * Describe a workflow
 * GET /workflows/:name
 */
app.get("/workflows/:name", async (c) => {
  const name = c.req.param("name");

  try {
    const registryActor = client.workflowRegistry.getOrCreate(["global"]);
    const metadata = await registryActor.describe(name);
    if (!metadata) {
      return c.json({ error: "Workflow not found" }, 404);
    }
    return c.json(metadata);
  } catch (error) {
    return c.json({ error: "Workflow not found" }, 404);
  }
});

// Start server
if (process.env.NODE_ENV !== "test") {
  serve({
    fetch: app.fetch,
    port: config.port,
  }, (info) => {
    console.log(`Server running on http://localhost:${info.port}`);
  });
}

// Export for testing
export { app };
export default app;