import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createFilteredRepo } from "../mcp/outage-lab/src/test-support/fixture-repo.ts";
import { applySection, END_MARKER, renderMcpSection, START_MARKER } from "./mcp-docs.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const document = readFileSync(join(root, "docs", "KIRO.md"), "utf8");

const HINT = "Run `npm run mcp:docs` to refresh docs/KIRO.md.";

describe("docs/KIRO.md MCP section", () => {
  it("has one pair of markers, in order", () => {
    expect(document.split(START_MARKER).length - 1).toBe(1);
    expect(document.split(END_MARKER).length - 1).toBe(1);
    expect(document.indexOf(START_MARKER)).toBeLessThan(document.indexOf(END_MARKER));
  });

  it(`equals what the generator renders now. ${HINT}`, async () => {
    const section = await renderMcpSection(root);
    const start = document.indexOf(START_MARKER);
    const end = document.indexOf(END_MARKER) + END_MARKER.length;
    expect(document.slice(start, end), HINT).toBe(section);
  });

  it(`leaves the rest of the document untouched when applied. ${HINT}`, async () => {
    const section = await renderMcpSection(root);
    expect(applySection(document, section), HINT).toBe(document);
  });
  it("uses the same public inventory when local-only fixture paths are present", async () => {
    const repo = createFilteredRepo({ sourceRoot: root, hideFixtures: ["ioda", "ripestat"] });
    try {
      const expected = await renderMcpSection(repo.root);
      repo.writeFile("fixtures/ioda/iberia/ES.json", "");
      repo.writeFile("fixtures/ripestat/iberia/ES.json", "");
      await expect(renderMcpSection(repo.root)).resolves.toBe(expected);
    } finally {
      repo.cleanup();
    }
  });
});
