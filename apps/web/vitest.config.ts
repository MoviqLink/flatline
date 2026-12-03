import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@flatline/engine": src("../../packages/engine/src/index.ts"),
      "@flatline/catalog-types": src("../../packages/catalog-types/src/index.ts"),
      "@flatline/compact": src("../../packages/compact/src/index.ts"),
      "@flatline/radio/desk": src("../radio/src/query-reply.ts"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}", "src/**/*.property.test.{ts,tsx}", "build/**/*.test.ts"],
    setupFiles: ["src/test-support/setup.ts"],
  },
});
