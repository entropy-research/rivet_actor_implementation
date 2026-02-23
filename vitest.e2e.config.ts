import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/e2e/**/*.test.ts"],
    testTimeout: 120000, // 2 minutes default for e2e tests
    hookTimeout: 180000, // 3 minutes for setup/teardown
    globals: true,
    environment: "node",
    pool: "forks",
    poolOptions: {
      forks: {
        singleFork: true, // Run tests serially to avoid sandbox conflicts
      },
    },
  },
  resolve: {
    alias: {
      "@": "./src",
    },
  },
});