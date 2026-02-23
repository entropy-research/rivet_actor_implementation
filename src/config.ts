/**
 * Configuration for the Rivet Actor Implementation
 * 
 * Set these environment variables before running:
 * - PORT: Server port (default: 3000)
 * - DAYTONA_API_KEY: Daytona API key
 * - DAYTONA_SERVER_URL: Daytona API URL (default: https://app.daytona.io/api)
 * - DAYTONA_TARGET: Daytona target region (default: us)
 * - ANTHROPIC_API_KEY: For Claude Code agent
 * - OPENAI_API_KEY: For Codex agent
 */

import { config as dotenvConfig } from "dotenv";

// Load .env file
dotenvConfig();

export const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  nodeEnv: process.env.NODE_ENV || "development",

  // Daytona sandbox configuration
  daytona: {
    apiKey: process.env.DAYTONA_API_KEY,
    serverUrl: process.env.DAYTONA_SERVER_URL || "https://app.daytona.io/api",
    target: process.env.DAYTONA_TARGET || "us",
  },

  // Agent API keys
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY,
  },

  openai: {
    apiKey: process.env.OPENAI_API_KEY,
  },

  // Agent API keys (passed to sandbox) - legacy format
  agentKeys: {
    anthropic: process.env.ANTHROPIC_API_KEY,
    openai: process.env.OPENAI_API_KEY,
  },

  // Sandbox Agent configuration
  sandboxAgent: {
    port: parseInt(process.env.SANDBOX_AGENT_PORT || "2468", 10),
    snapshot: process.env.SANDBOX_AGENT_SNAPSHOT || "sandbox-agent-ready",
  },

  // Rivet configuration
  rivet: {
    endpoint: process.env.RIVET_ENDPOINT || "http://localhost:6420",
    token: process.env.RIVET_TOKEN,
    cloudApiToken: process.env.RIVET_CLOUD_API_TOKEN,
    project: process.env.RIVET_PROJECT,
    organization: process.env.RIVET_ORGANIZATION,
  },

  // GitHub configuration (Phase 2)
  github: {
    appId: process.env.GITHUB_APP_ID,
    privateKey: process.env.GITHUB_PRIVATE_KEY,
    webhookSecret: process.env.GITHUB_WEBHOOK_SECRET,
    testRepo: process.env.TEST_GITHUB_REPO,
    installationId: process.env.GITHUB_INSTALLATION_ID,
  },

  // Slack configuration (Phase 2)
  slack: {
    botToken: process.env.SLACK_BOT_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    testChannel: process.env.SLACK_TEST_CHANNEL,
  },

  // Freestyle configuration (Phase 4)
  freestyle: {
    apiKey: process.env.FREESTYLE_API_KEY,
    domain: process.env.FREESTYLE_DOMAIN,
  },
};

export type Config = typeof config;