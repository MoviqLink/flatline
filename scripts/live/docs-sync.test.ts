import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateStateFile } from "@flatline/catalog-types";
import { ROOT } from "../build-catalog/node-fs.ts";
import { API_DOC_PATH, buildApiDoc } from "./build-api-doc.ts";

const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`;
    if (statSync(join(ROOT, rel)).isDirectory())
      return n === "dist" || n === "node_modules" ? [] : sources(rel);
    return /\.(ts|tsx)$/.test(n) ? [rel] : [];
  });
}

describe("docs/API.md", () => {
  it("equals the output of the generator", async () => {
    expect(readFileSync(API_DOC_PATH, "utf8")).toBe(await buildApiDoc());
  });

  it("holds an example state file that passes the validator", () => {
    const doc = read("docs/API.md");
    const block = /### Example[\s\S]*?```json\n([\s\S]*?)\n```/.exec(doc)?.[1];
    expect(block).toBeDefined();
    const v = validateStateFile(JSON.parse(block as string));
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(Object.values(v.value.grid).some((g) => g.operatorFeed)).toBe(true);
      expect(Object.values(v.value.grid).some((g) => !g.operatorFeed)).toBe(true);
    }
  });

  it("gives the MCP address, the five tools and a client configuration", () => {
    const doc = read("docs/API.md");
    expect(doc).toContain("/mcp");
    for (const t of ["list_zones", "get_zone", "get_line", "list_blackouts", "get_scoreboard"])
      expect(doc).toContain(`\`${t}\``);
    expect(doc).toContain('"mcpServers"');
    expect(doc).toContain("2025-11-25");
    expect(doc).toContain("written by hand");
  });
});

describe(".kiro/steering/tech.md", () => {
  const tech = read(".kiro/steering/tech.md");
  it("describes the scheduled snapshot, the files and the Worker, with no cron or database in the Worker", () => {
    expect(tech).toContain("npm run live:snapshot");
    expect(tech).toContain("`LIVE_ORIGIN`");
    expect(tech).toContain("It has no cron, no storage and no key.");
    expect(tech).toContain("There is no database");
    expect(tech).not.toContain("Durable Object");
  });

  it("keeps the free-plan budget section", () => {
    expect(tech).toContain("## Cloudflare free-plan budget (hard limits)");
    expect(tech).toContain("10 ms CPU and 50 subrequests per invocation");
    expect(tech).toContain("100,000 requests and 100,000 rows written per day.");
  });
});

describe("the files of this spec", () => {
  const files = [
    ...sources("scripts/live"),
    ...sources("apps/worker/src"),
    ...sources("packages/catalog-types/src").filter((f) => /state|live/.test(f)),
    ...sources("apps/web/src/data").filter((f) => /live|loaders/.test(f)),
  ];

  it("hold at most 150 lines each", () => {
    expect(files.length).toBeGreaterThan(30);
    for (const f of files)
      expect([f, read(f).split("\n").length - 1]).toEqual([
        f,
        Math.min(150, read(f).split("\n").length - 1),
      ]);
  });

  it("name no product or company of another service", () => {
    const text = [
      ...files.filter((f) => !f.endsWith("docs-sync.test.ts")),
      "docs/API.md",
      "apps/worker/wrangler.toml",
      ".github/workflows/live-reading.yml",
    ]
      .map(read)
      .join("\n")
      .toLowerCase();
    for (const name of [
      "google",
      "amazon",
      "microsoft",
      "openai",
      "anthropic",
      "twitter",
      "facebook",
    ]) {
      expect(text).not.toContain(name);
    }
  });
});
