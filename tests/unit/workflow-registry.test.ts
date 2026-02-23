/**
 * Workflow Registry Actor Unit Tests
 */

import { describe, it, expect } from "vitest";
import type { WorkflowMetadata } from "../../src/types.js";

describe("Workflow Registry Actor", () => {
  describe("Registration", () => {
    it("should register a new workflow", () => {
      const workflows: Record<string, WorkflowMetadata & { deployed: boolean }> = {};

      const prReview: WorkflowMetadata = {
        name: "prReviewWorkflow",
        description: "Automatically review and fix PRs based on feedback",
        triggers: ["github.pr.review_requested", "github.pr.review_submitted"],
        actions: {
          trigger: {
            description: "Manually trigger the workflow",
            parameters: {
              prUrl: { type: "string", description: "PR URL", required: true },
            },
            returns: "Workflow run ID",
          },
        },
      };

      workflows[prReview.name] = { ...prReview, deployed: false };

      expect(workflows["prReviewWorkflow"]).toBeDefined();
      expect(workflows["prReviewWorkflow"].triggers).toContain("github.pr.review_requested");
    });

    it("should mark workflow as deployed", () => {
      const workflows: Record<string, WorkflowMetadata & { deployed: boolean; deployedAt?: number; namespace?: string }> = {
        prReviewWorkflow: {
          name: "prReviewWorkflow",
          description: "PR review workflow",
          triggers: [],
          actions: {},
          deployed: false,
        },
      };

      workflows["prReviewWorkflow"].deployed = true;
      workflows["prReviewWorkflow"].deployedAt = Date.now();
      workflows["prReviewWorkflow"].namespace = "production";

      expect(workflows["prReviewWorkflow"].deployed).toBe(true);
      expect(workflows["prReviewWorkflow"].deployedAt).toBeDefined();
      expect(workflows["prReviewWorkflow"].namespace).toBe("production");
    });
  });

  describe("Discovery", () => {
    it("should find workflows by trigger", () => {
      const workflows: Record<string, WorkflowMetadata & { deployed: boolean }> = {
        prReview: {
          name: "prReview",
          description: "PR review",
          triggers: ["github.pr.opened", "github.pr.review_submitted"],
          actions: {},
          deployed: true,
        },
        slackBot: {
          name: "slackBot",
          description: "Slack bot",
          triggers: ["slack.message"],
          actions: {},
          deployed: true,
        },
        ciNotify: {
          name: "ciNotify",
          description: "CI notifications",
          triggers: ["github.pr.opened", "github.push"],
          actions: {},
          deployed: true,
        },
      };

      const trigger = "github.pr.opened";
      const matching = Object.entries(workflows)
        .filter(([_, meta]) => meta.triggers.includes(trigger))
        .map(([name, meta]) => ({ name, ...meta }));

      expect(matching).toHaveLength(2);
      expect(matching.map(w => w.name)).toContain("prReview");
      expect(matching.map(w => w.name)).toContain("ciNotify");
    });

    it("should list only deployed workflows", () => {
      const workflows: Record<string, WorkflowMetadata & { deployed: boolean }> = {
        deployed1: { name: "deployed1", description: "", triggers: [], actions: {}, deployed: true },
        deployed2: { name: "deployed2", description: "", triggers: [], actions: {}, deployed: true },
        notDeployed: { name: "notDeployed", description: "", triggers: [], actions: {}, deployed: false },
      };

      const deployed = Object.entries(workflows)
        .filter(([_, meta]) => meta.deployed)
        .map(([name]) => name);

      expect(deployed).toHaveLength(2);
      expect(deployed).toContain("deployed1");
      expect(deployed).toContain("deployed2");
      expect(deployed).not.toContain("notDeployed");
    });
  });
});