/**
 * `npm run validate` is reproducible: nothing the writer puts in a versioned file comes from the
 * clock. Two runs with different clocks give the same bytes, and a Fact takes its `retrievedAt`
 * from the retrieval record of its sources.
 */
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeFs } from "./fake-fs.ts";
import { RETRIEVAL_RECORD, retrievedAtFor } from "./retrieval-record.ts";
import { OUTPUT_FILES, validate } from "./run.ts";
import type { Scoreboard } from "./scoreboard.ts";
import type { ScoreboardFact } from "./scoreboard-headline.ts";
import { makeDetector } from "./scoreboard-testkit.ts";
import { TABLE_FILE } from "./statistics-table-writer.ts";

const onset = "2025-04-28T10:33:00Z";
const quantiles = { p50: null, p90: null, p99: null, max: null };
const json: Record<string, unknown> = {
  "reference/expected.json": {
    events: [],
    control: { windows: 0, zoneHours: 0, peakShareQuantiles: quantiles, settings: [] },
  },
  "reference/iberia-witnesses.json": { generated: { event: "e", assumedOnsetUtc: onset } },
  "reference/earlier-weeks.json": {
    windows: 0,
    zoneHours: 0,
    peakShareQuantiles: quantiles,
    settings: [],
    weeks: [],
  },
  "reference/events.json": [{ id: "e", assumedOnsetUtc: onset, countries: ["ES"] }],
};
const events = [{ watch: true, confirmed: true, dWatch: 60, dConfirmed: 120 }];

function runAt(clockMs: number): Map<string, string> {
  vi.useFakeTimers();
  vi.setSystemTime(clockMs);
  const written = new Map<string, string>();
  validate({
    fs: fakeFs(Object.keys(json), json),
    write: (path, text) => void written.set(path, text),
    retrieval: RETRIEVAL_RECORD,
    engineVersion: "0.0.0",
    settingsHash: () => "hash-1",
    detector: () => makeDetector(events, []),
  });
  return written;
}

afterEach(() => vi.useRealTimers());

describe("reproducible validate", () => {
  it("writes the scoreboard files and the table", () => {
    expect([...runAt(0).keys()]).toEqual([...OUTPUT_FILES, TABLE_FILE]);
  });

  it("two runs with two different clocks give identical bytes", () => {
    const a = runAt(Date.UTC(2026, 0, 1));
    const b = runAt(Date.UTC(2031, 5, 17, 13, 45, 12));
    expect([...b.keys()]).toEqual([...a.keys()]);
    for (const [path, text] of a) expect(b.get(path)).toBe(text);
  });

  it("holds for any two clocks", () => {
    const at = fc.integer({ min: 0, max: 4_000_000_000_000 });
    fc.assert(
      fc.property(at, at, (x, y) => {
        const a = runAt(x);
        const b = runAt(y);
        for (const [path, text] of a) expect(b.get(path)).toBe(text);
      }),
      { numRuns: 20 },
    );
  });

  it("no clock value of the run reaches the files", () => {
    const text = [...runAt(Date.UTC(2040, 1, 2, 3, 4, 5)).values()].join("\n");
    expect(text).not.toContain("2040-02-02");
    expect(text).not.toContain("runtimeSeconds");
    expect(text).not.toContain("generatedAt");
  });

  it("every Fact takes its retrievedAt from the retrieval record of its sources", () => {
    const board = JSON.parse(runAt(0).get(OUTPUT_FILES[0]) ?? "{}") as Scoreboard;
    const facts = Object.values(board.headline).filter(
      (v): v is ScoreboardFact =>
        typeof v === "object" && v !== null && "retrievedAt" in v && "sourceId" in v,
    );
    expect(facts.length).toBeGreaterThan(0);
    for (const f of facts) {
      expect(f.retrievedAt).toBe(retrievedAtFor(RETRIEVAL_RECORD, f.sourceId));
    }
  });

  it("the record has an entry for every source with fixtures, and the latest of several wins", () => {
    for (const id of [
      "energy-charts",
      "ioda",
      "ree",
      "ripe-atlas",
      "ripestat",
      "sensor-community",
      "wspr",
    ]) {
      expect(RETRIEVAL_RECORD[id]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    }
    expect(retrievedAtFor(RETRIEVAL_RECORD, ["ioda", "ree"])).toBe(RETRIEVAL_RECORD["ree"]);
  });
});
