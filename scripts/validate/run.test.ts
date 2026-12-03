import { describe, expect, it } from "vitest";
import { fakeFs } from "./fake-fs.ts";
import { OUTPUT_FILES, validate } from "./run.ts";
import type { RunDeps } from "./run.ts";
import { TABLE_FILE } from "./statistics-table-writer.ts";

const onset = "2025-04-28T10:33:00Z";
const quantiles = { p50: null, p90: null, p99: null, max: null };
const emptyReference = {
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
const oneEventReference = {
  ...emptyReference,
  "reference/expected.json": {
    events: [
      {
        id: "e",
        assumedOnsetUtc: onset,
        zones: [{ country: "ES", probesConnected: 999, peakDisconnected20min: 0 }],
      },
    ],
    control: {},
  },
  "reference/events.json": [{ id: "e", assumedOnsetUtc: onset, countries: ["ES"] }],
};
const atlas = {
  "fixtures/ripe-atlas/e/probes.json.gz": {
    meta: { day: "20250428" },
    objects: [{ id: 1, country_code: "ES", asn_v4: 1, status_name: "Connected", is_anchor: false }],
  },
  "fixtures/ripe-atlas/e/connections.json.gz": [],
};

function run(json: Record<string, unknown>, extra: Partial<RunDeps> = {}) {
  const written = new Map<string, string>();
  const summary = validate({
    fs: fakeFs(Object.keys(json), json),
    write: (path, text) => void written.set(path, text),
    retrieval: { "ripe-atlas": "2026-01-01T00:00:00Z" },
    settingsHash: () => "hash-1",
    ...extra,
  });
  return { summary, written };
}

describe("validate", () => {
  it("is partial with exit 0 when only absent fixtures stop a comparison, and writes both files, headed by the script and the inputs", () => {
    const { summary, written } = run(emptyReference);
    expect(summary.stderr).toEqual([]);
    expect(summary.exitCode).toBe(0);
    expect(summary.stdout[0]).toBe("acceptance gate: partial");
    expect(summary.stdout.some((l) => l.startsWith("not run"))).toBe(true);
    expect([...written.keys()]).toEqual([...OUTPUT_FILES, TABLE_FILE]);
    const board = JSON.parse(written.get(OUTPUT_FILES[0]) ?? "{}") as {
      generatedBy: { script: string; inputs: string[] };
      settingsHash: string;
    };
    expect(board.generatedBy.script).toBe("scripts/validate/main.ts");
    expect(board.generatedBy.inputs).toContain("reference/expected.json");
    expect(board.settingsHash).toBe("hash-1");
    expect(written.get(OUTPUT_FILES[1])).toContain("scripts/validate/main.ts");
  });

  it("exits 1 on a mismatch and lists its path, expected and computed value", () => {
    const { summary } = run({ ...oneEventReference, ...atlas });
    expect(summary.exitCode).toBe(1);
    expect(summary.stderr).toContain(
      "mismatch: events.e.ES.probesConnected expected 999 computed 1",
    );
  });

  it("exits 1 when a committed earlier-week RIPE Atlas file is absent, and names it", () => {
    const { summary } = run({ ...oneEventReference, ...atlas });
    expect(summary.stderr).toContain(
      "required file absent: fixtures/ripe-atlas/e/connections.minus1w.json.gz",
    );
  });

  it("exits 2 when an adapter cannot read a present file, apart from a mismatch", () => {
    const bad = {
      ...oneEventReference,
      ...atlas,
      "fixtures/ripe-atlas/e/probes.json.gz": "not an archive",
    };
    const { summary } = run(bad);
    expect(summary.exitCode).toBe(2);
    expect(
      summary.stderr.some((l) => l.startsWith("adapter error: events.e.ES.probesConnected")),
    ).toBe(true);
  });

  it("exits 2 when a required Event-window fixture is absent", () => {
    const { summary } = run(oneEventReference);
    expect(summary.exitCode).toBe(2);
    expect(summary.stderr).toContain(
      "structural: required fixture absent: fixtures/ripe-atlas/e/connections.json.gz, fixtures/ripe-atlas/e/probes.json.gz",
    );
  });

  it("exits 2 when the reference files cannot be read, and writes the scoreboard anyway", () => {
    const { summary, written } = run({});
    expect(summary.exitCode).toBe(2);
    expect(summary.stderr[0]).toContain("cannot read the reference files");
    expect(written.size).toBe(2);
  });

  it("exits 2 when the scoreboard cannot be written", () => {
    const { summary } = run(emptyReference, {
      write: () => {
        throw new Error("disk full");
      },
    });
    expect(summary.exitCode).toBe(2);
    expect(summary.stderr[0]).toBe("cannot write the scoreboard: disk full");
  });

  it("names the fixtures that were not run, in the output and in both files, for a partial result", () => {
    const { summary, written } = run(emptyReference);
    const absent = summary.stdout.filter((l) => l.startsWith("  absent: "));
    expect(absent.length).toBeGreaterThan(0);
    const board = JSON.parse(written.get(OUTPUT_FILES[0]) ?? "{}") as { notRunFiles: string[] };
    const markdown = written.get(OUTPUT_FILES[1]) ?? "";
    for (const file of board.notRunFiles) expect(markdown).toContain(`\`${file}\``);
    expect(markdown).toContain("hand measurements with different bins");
  });

  it("exits 2 when only the second file cannot be written", () => {
    let calls = 0;
    const { summary } = run(emptyReference, {
      write: () => {
        calls += 1;
        if (calls === 2) throw new Error("read-only");
      },
    });
    expect(summary.exitCode).toBe(2);
    expect(summary.stderr[0]).toBe("cannot write the scoreboard: read-only");
  });
});
