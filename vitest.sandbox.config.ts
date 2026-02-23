import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/sandbox/**/*.test.ts"],
    testTimeout: 180000, // 3 minutes for sandbox tests
  },
});