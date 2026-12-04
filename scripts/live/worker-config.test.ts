import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PATH = new URL("../../apps/worker/wrangler.toml", import.meta.url);
const toml = readFileSync(PATH, "utf8");
const code = toml
  .split("\n")
  .filter((l) => !l.trim().startsWith("#"))
  .join("\n");

describe("wrangler.toml", () => {
  it("names the Worker and serves the built site with the single-page fallback", () => {
    expect(code).toMatch(/^name = "flatline-observatory"$/m);
    expect(code).toMatch(/^not_found_handling = "single-page-application"$/m);
    expect(code).toMatch(/directory = "\.\.\/web\/dist\/site"/);
  });

  it("has no cron, no storage binding and no secret", () => {
    for (const word of [
      "crons",
      "triggers",
      "d1_databases",
      "durable_objects",
      "kv_namespaces",
      "r2_buckets",
      "queues",
      "secret",
      "KEY",
      "TOKEN",
    ]) {
      expect(code).not.toContain(word);
    }
    expect(code).toMatch(
      /^LIVE_ORIGIN = "https:\/\/raw\.githubusercontent\.com\/MoviqLink\/flatline\/live"$/m,
    );
  });

  it("runs the Worker first only for the live paths", () => {
    expect(code).toContain(
      'run_worker_first = ["/live/*", "/api/*", "/lite", "/lite/*", "/mcp", "/a2a", "/.well-known/agent-card.json"]',
    );
  });
});
