import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests run against the source of every library package, never against its dist/, so that a
    // missing or stale build cannot make a test pass or fail. Exact match only: subpaths are not
    // aliased. scripts/vitest-aliases.test.ts keeps this list complete.
    alias: ["engine", "catalog-types", "adapters", "compact"].map((name) => ({
      find: new RegExp(`^@flatline/${name}$`),
      replacement: fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url)),
    })),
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
