import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { findEvent, loadEvents } from "./events.ts";
import { fixturePaths, fixturesPresent, witnessesWithFixtures } from "./fixtures.ts";
import { findMethodSection, loadMethodSections, splitSections } from "./method-sections.ts";
import { WITNESS_REGISTRY, findEntry } from "./registry-view.ts";
import { resolveRepoRoot } from "./repo-root.ts";
import { toleranceFor } from "./tolerance.ts";
import { isWeekOffset, weekSuffix, windowShiftSeconds } from "./week.ts";

const root = resolveRepoRoot();
const tmpRoots: string[] = [];

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), "outage-lab-loaders-"));
  tmpRoots.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tmpRoots) rmSync(dir, { recursive: true, force: true });
});

describe("events", () => {
  it("loads the iberia event with its onset as epoch seconds and ISO 8601", () => {
    const iberia = findEvent(root, "iberia");
    expect(iberia).toBeDefined();
    expect(iberia?.onsetUtc).toBe(Date.UTC(2025, 3, 28, 10, 33, 0) / 1000);
    expect(iberia?.onsetIso).toBe("2025-04-28T10:33:00.000Z");
    expect(iberia?.countries).toEqual(["ES", "PT"]);
  });

  it("returns undefined for an unknown event and caches the list", () => {
    expect(findEvent(root, "atlantis")).toBeUndefined();
    expect(loadEvents(root)).toBe(loadEvents(root));
  });

  it("throws a plain error for a malformed events file", () => {
    const dir = tempRoot();
    mkdirSync(join(dir, "reference"));
    writeFileSync(join(dir, "reference", "events.json"), '{"not":"a list"}');
    expect(() => loadEvents(dir)).toThrow("not a list");
  });
});

describe("registry view", () => {
  it("re-exports the adapters registry and finds entries by id", () => {
    expect(WITNESS_REGISTRY.length).toBeGreaterThan(0);
    const first = WITNESS_REGISTRY[0];
    expect(first).toBeDefined();
    if (first) expect(findEntry(first.id)).toBe(first);
  });
});

describe("week", () => {
  it("maps each offset to its file suffix", () => {
    expect([0, 1, 2, 3].map((k) => weekSuffix(k as 0 | 1 | 2 | 3))).toEqual([
      "",
      ".minus1w",
      ".minus2w",
      ".minus3w",
    ]);
  });

  it("shifts the window start by K times 7 days", () => {
    expect(windowShiftSeconds(0)).toBe(0);
    expect(windowShiftSeconds(1)).toBe(7 * 24 * 3600);
    expect(windowShiftSeconds(3)).toBe(3 * 7 * 24 * 3600);
  });

  it("accepts only 0 to 3", () => {
    expect([0, 1, 2, 3].every(isWeekOffset)).toBe(true);
    expect([-1, 4, 1.5, "1", null].some(isWeekOffset)).toBe(false);
  });
});

describe("fixtures", () => {
  it("is present for ripe-atlas, iberia, ES and lists its earlier-week files", () => {
    expect(fixturesPresent(root, "ripe-atlas", "iberia", "ES")).toBe(true);
    expect(fixturesPresent(root, "ripe-atlas", "iberia", "ES", 2)).toBe(true);
    expect(witnessesWithFixtures(root, "iberia", "ES")).toContain("ripe-atlas");
    const paths = fixturePaths(root, "ripe-atlas", "iberia", "ES", 1);
    expect(paths.map((p) => p.split("/").pop())).toEqual([
      "connections.minus1w.json.gz",
      "probes.minus1w.json.gz",
    ]);
  });

  it("is absent for an unknown event", () => {
    expect(fixturesPresent(root, "ripe-atlas", "atlantis", "ES")).toBe(false);
    expect(witnessesWithFixtures(root, "atlantis", "ES")).toEqual([]);
  });

  it("is absent in a repository tree without the files", () => {
    expect(fixturesPresent(tempRoot(), "ripe-atlas", "iberia", "ES")).toBe(false);
  });

  it("has no shape for earlier weeks of same-window witnesses or for ree outside ES", () => {
    expect(fixturePaths(root, "wspr", "iberia", "ES", 1)).toEqual([]);
    expect(fixturesPresent(root, "ree", "iberia", "PT")).toBe(false);
  });
});

describe("method sections", () => {
  it("finds sections by exact title and by case-insensitive part of a title", () => {
    const sections = loadMethodSections(root);
    expect(findMethodSection(sections, "Control")?.title).toBe("Control");
    expect(findMethodSection(sections, "probe statistic")?.title).toBe(
      "Probe statistic (RIPE Atlas)",
    );
    expect(findMethodSection(sections, "Tolerances")?.body).toContain("0.02");
    expect(findMethodSection(sections, "no such section")).toBeUndefined();
    expect(loadMethodSections(root)).toBe(sections);
  });

  it("splits on level-two headings only and ignores headings inside code fences", () => {
    const sections = splitSections(
      "# Title\n\nintro\n\n## A\nbody a\n### sub\nmore\n\n```\n## not a heading\n```\n\n## B\nbody b\n",
    );
    expect(sections.map((s) => s.title)).toEqual(["A", "B"]);
    expect(sections[0]?.body).toContain("### sub");
    expect(sections[0]?.body).toContain("## not a heading");
    expect(sections[1]?.body).toBe("body b");
  });
});

describe("tolerance", () => {
  it("is 0 for counts, window starts and lists", () => {
    expect(toleranceFor("count")).toBe(0);
    expect(toleranceFor("windowStart")).toBe(0);
    expect(toleranceFor("list")).toBe(0);
  });

  it("is 0.02 for ratios", () => {
    expect(toleranceFor("number")).toBe(0.02);
  });
});
