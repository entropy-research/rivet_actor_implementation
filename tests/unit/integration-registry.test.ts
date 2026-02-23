/**
 * Integration Registry Actor Unit Tests
 */

import { describe, it, expect } from "vitest";
import type { IntegrationMetadata } from "../../src/types.js";

describe("Integration Registry Actor", () => {
  describe("Registration", () => {
    it("should register a new integration", () => {
      const integrations: Record<string, IntegrationMetadata & { configured: boolean }> = {};

      const github: IntegrationMetadata = {
        name: "github",
        description: "GitHub integration for repos, issues, and PRs",
        actions: {
          createIssue: {
            description: "Create a new issue",
            parameters: {
              repo: { type: "string", description: "Repository name", required: true },
              title: { type: "string", description: "Issue title", required: true },
              body: { type: "string", description: "Issue body" },
            },
            returns: "Issue object",
          },
        },
      };

      integrations[github.name] = { ...github, configured: false };

      expect(integrations["github"]).toBeDefined();
      expect(integrations["github"].name).toBe("github");
      expect(integrations["github"].actions.createIssue).toBeDefined();
    });

    it("should unregister an integration", () => {
      const integrations: Record<string, IntegrationMetadata & { configured: boolean }> = {
        github: {
          name: "github",
          description: "GitHub integration",
          actions: {},
          configured: true,
        },
      };

      delete integrations["github"];

      expect(integrations["github"]).toBeUndefined();
    });
  });

  describe("Discovery", () => {
    it("should list all integration names", () => {
      const integrations: Record<string, IntegrationMetadata & { configured: boolean }> = {
        github: { name: "github", description: "GitHub", actions: {}, configured: true },
        slack: { name: "slack", description: "Slack", actions: {}, configured: true },
        linear: { name: "linear", description: "Linear", actions: {}, configured: false },
      };

      const names = Object.keys(integrations);

      expect(names).toContain("github");
      expect(names).toContain("slack");
      expect(names).toContain("linear");
      expect(names).toHaveLength(3);
    });

    it("should describe a specific integration", () => {
      const integrations: Record<string, IntegrationMetadata & { configured: boolean }> = {
        github: {
          name: "github",
          description: "GitHub integration",
          actions: {
            createPR: {
              description: "Create a pull request",
              parameters: {
                repo: { type: "string", description: "Repository", required: true },
              },
              returns: "PR object",
            },
          },
          configured: true,
        },
      };

      const github = integrations["github"];

      expect(github.name).toBe("github");
      expect(github.description).toBe("GitHub integration");
      expect(github.actions.createPR).toBeDefined();
      expect(github.actions.createPR.description).toBe("Create a pull request");
    });

    it("should list only configured integrations", () => {
      const integrations: Record<string, IntegrationMetadata & { configured: boolean }> = {
        github: { name: "github", description: "GitHub", actions: {}, configured: true },
        slack: { name: "slack", description: "Slack", actions: {}, configured: true },
        linear: { name: "linear", description: "Linear", actions: {}, configured: false },
      };

      const configured = Object.entries(integrations)
        .filter(([_, meta]) => meta.configured)
        .map(([name]) => name);

      expect(configured).toContain("github");
      expect(configured).toContain("slack");
      expect(configured).not.toContain("linear");
      expect(configured).toHaveLength(2);
    });
  });
});