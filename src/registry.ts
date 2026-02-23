/**
 * Rivet Actor Registry
 * 
 * Sets up all actors and exports the registry for use by the server.
 */

import { setup } from "rivetkit";
import { session } from "./actors/session.js";
import { integrationRegistry } from "./actors/integration-registry.js";
import { workflowRegistry } from "./actors/workflow-registry.js";

/**
 * Main registry containing all actors
 */
export const registry = setup({
  use: {
    session,
    integrationRegistry,
    workflowRegistry,
  },
});

export type Registry = typeof registry;