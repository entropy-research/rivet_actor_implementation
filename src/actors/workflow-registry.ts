/**
 * Workflow Registry Actor
 * 
 * Singleton actor that tracks all available workflows and their metadata.
 * Enables dynamic discovery of workflows by agents.
 * 
 * Responsibilities:
 * - Store workflow metadata (name, description, triggers, actions)
 * - Provide list/describe APIs for discovery
 * - Track workflow deployment status
 */

import { actor } from "rivetkit";
import type { WorkflowMetadata } from "../types.js";

// Registry state
interface WorkflowRegistryState {
  workflows: Record<string, WorkflowMetadata & { 
    deployed: boolean;
    deployedAt?: number;
    namespace?: string;
  }>;
}

export const workflowRegistry = actor({
  state: {
    workflows: {},
  } as WorkflowRegistryState,

  actions: {
    /**
     * Register a new workflow
     */
    register: (c, workflow: WorkflowMetadata & { 
      deployed?: boolean;
      namespace?: string;
    }) => {
      c.state.workflows[workflow.name] = {
        ...workflow,
        deployed: workflow.deployed ?? false,
        deployedAt: workflow.deployed ? Date.now() : undefined,
        namespace: workflow.namespace,
      };
      c.broadcast("workflowRegistered", { name: workflow.name });
      return { registered: true, name: workflow.name };
    },

    /**
     * Unregister a workflow
     */
    unregister: (c, name: string) => {
      if (c.state.workflows[name]) {
        delete c.state.workflows[name];
        c.broadcast("workflowUnregistered", { name });
        return { unregistered: true };
      }
      return { unregistered: false, error: "Workflow not found" };
    },

    /**
     * List all registered workflow names
     */
    list: (c) => Object.keys(c.state.workflows),

    /**
     * Get metadata for a specific workflow
     */
    describe: (c, name: string) => {
      const workflow = c.state.workflows[name];
      if (!workflow) {
        throw new Error(`Workflow not found: ${name}`);
      }
      return workflow;
    },

    /**
     * Get all workflows with their metadata
     */
    describeAll: (c) => c.state.workflows,

    /**
     * Mark a workflow as deployed
     */
    markDeployed: (c, name: string, namespace: string) => {
      if (c.state.workflows[name]) {
        c.state.workflows[name].deployed = true;
        c.state.workflows[name].deployedAt = Date.now();
        c.state.workflows[name].namespace = namespace;
        return { updated: true };
      }
      return { updated: false, error: "Workflow not found" };
    },

    /**
     * Get only deployed workflows
     */
    listDeployed: (c) =>
      Object.entries(c.state.workflows)
        .filter(([_, meta]) => meta.deployed)
        .map(([name]) => name),

    /**
     * Find workflows by trigger
     */
    findByTrigger: (c, trigger: string) =>
      Object.entries(c.state.workflows)
        .filter(([_, meta]) => meta.triggers.includes(trigger))
        .map(([workflowName, meta]) => ({ ...meta, name: workflowName })),
  },
});

export type WorkflowRegistryActor = typeof workflowRegistry;