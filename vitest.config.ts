import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests run against the engine source, never against packages/engine/dist, so that a stale
    // build cannot make a test pass or fail. Exact match only: subpaths are not aliased.
    alias: [
      {
        find: /^@flatline\/engine$/,
        replacement: fileURLToPath(new URL("./packages/engine/src/index.ts", import.meta.url)),
      },
    ],
  },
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
