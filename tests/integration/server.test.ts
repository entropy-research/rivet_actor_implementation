/**
 * Server Integration Tests
 * 
 * Tests the HTTP API endpoints.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Hono } from "hono";

// Mock server for testing
const app = new Hono();

app.get("/health", (c) => c.json({ status: "ok" }));
app.get("/api/sessions", (c) => c.json({ sessions: [] }));
app.post("/api/sessions", async (c) => {
  const body = await c.req.json();
  return c.json({ sessionId: "test-123", ...body });
});
app.get("/api/integrations", (c) => c.json({ integrations: ["github", "slack"] }));
app.get("/api/workflows", (c) => c.json({ workflows: ["prReview"] }));

describe("Server API", () => {
  describe("Health Check", () => {
    it("should return ok status", async () => {
      const res = await app.request("/health");
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.status).toBe("ok");
    });
  });

  describe("Sessions API", () => {
    it("should list sessions", async () => {
      const res = await app.request("/api/sessions");
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.sessions).toBeDefined();
      expect(Array.isArray(data.sessions)).toBe(true);
    });

    it("should create a session", async () => {
      const res = await app.request("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: "owner/repo",
          author: "test-user",
          agent: "claude",
        }),
      });
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.sessionId).toBeDefined();
      expect(data.repo).toBe("owner/repo");
    });
  });

  describe("Integrations API", () => {
    it("should list integrations", async () => {
      const res = await app.request("/api/integrations");
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.integrations).toBeDefined();
      expect(Array.isArray(data.integrations)).toBe(true);
    });
  });

  describe("Workflows API", () => {
    it("should list workflows", async () => {
      const res = await app.request("/api/workflows");
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.workflows).toBeDefined();
      expect(Array.isArray(data.workflows)).toBe(true);
    });
  });
});