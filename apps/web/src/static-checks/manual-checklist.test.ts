// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const text = readFileSync(
  new URL("../../../../.kiro/specs/observatory-map/manual-checklist.md", import.meta.url),
  "utf8",
);

// Data rows of the checks table: first cell is a number.
const rows = text
  .split("\n")
  .filter((line) => /^\|\s*\d+\s*\|/.test(line))
  .map((line) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );

// Columns: #, check, viewport, steps, expected result, requirements, result.
describe("manual checklist", () => {
  it("names the required requirements", () => {
    for (const req of ["3.5", "20.3", "20.8", "20.13"]) {
      expect(text).toContain(req);
    }
  });

  it("gives every row a viewport, an expected result and an empty result cell", () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row).toHaveLength(7);
      expect(row[2]).not.toBe("");
      expect(row[4]).not.toBe("");
      expect(row[5]).toMatch(/\d+\.\d+/);
      expect(row[6]).toBe("");
    }
  });
});
