import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
      "mcp/*/src/**/*.test.ts",
      "scripts/hooks/**/*.test.mjs",
      "scripts/**/*.test.ts",
    ],
    environment: "node",
  },
});
