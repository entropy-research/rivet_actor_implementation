/**
 * Integration Registry Actor
 * 
 * Singleton actor that tracks all available integrations and their API surfaces.
 * Enables dynamic discovery of integrations by agents and workflows.
 * 
 * Responsibilities:
 * - Store integration metadata (name, description, actions)
 * - Provide list/describe APIs for discovery
 * - Track which integrations are configured
 */

import { actor } from "rivetkit";
import type { IntegrationMetadata } from "../types.js";

// Registry state
interface IntegrationRegistryState {
  integrations: Record<string, IntegrationMetadata & { configured: boolean }>;
}

export const integrationRegistry = actor({
  state: {
    integrations: {},
  } as IntegrationRegistryState,

  actions: {
    /**
     * Register a new integration
     */
    register: (c, integration: IntegrationMetadata & { configured?: boolean }) => {
      c.state.integrations[integration.name] = {
        ...integration,
        configured: integration.configured ?? false,
      };
      c.broadcast("integrationRegistered", { name: integration.name });
      return { registered: true, name: integration.name };
    },

    /**
     * Unregister an integration
     */
    unregister: (c, name: string) => {
      if (c.state.integrations[name]) {
        delete c.state.integrations[name];
        c.broadcast("integrationUnregistered", { name });
        return { unregistered: true };
      }
      return { unregistered: false, error: "Integration not found" };
    },

    /**
     * List all registered integration names
     */
    list: (c) => Object.keys(c.state.integrations),

    /**
     * Get metadata for a specific integration
     */
    describe: (c, name: string) => {
      const integration = c.state.integrations[name];
      if (!integration) {
        throw new Error(`Integration not found: ${name}`);
      }
      return integration;
    },

    /**
     * Get all integrations with their metadata
     */
    describeAll: (c) => c.state.integrations,

    /**
     * Mark an integration as configured
     */
    markConfigured: (c, name: string, configured: boolean) => {
      if (c.state.integrations[name]) {
        c.state.integrations[name].configured = configured;
        return { updated: true };
      }
      return { updated: false, error: "Integration not found" };
    },

    /**
     * Get only configured integrations
     */
    listConfigured: (c) => 
      Object.entries(c.state.integrations)
        .filter(([_, meta]) => meta.configured)
        .map(([name]) => name),
  },
});

export type IntegrationRegistryActor = typeof integrationRegistry;