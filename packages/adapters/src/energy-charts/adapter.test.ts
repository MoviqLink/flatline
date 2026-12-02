import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AdapterResult, IrregularSeries, LevelSeries, LevelWitness } from "../types.js";
import { findEntry, lookupSignal } from "../registry/witness-registry.js";
import { parseFrequency, parsePublicPower } from "./adapter.js";

// Contract test against the recorded energy-charts payloads in fixtures/energy-charts/.
// Read only. No network. Numbers come from the fixtures and reference/iberia-witnesses.json,
// except the fixture facts of Requirement 11.18.

const FIXTURE_DIR = fileURLToPath(new URL("../../../../fixtures/energy-charts/", import.meta.url));
const REFERENCE_FILE = fileURLToPath(
  new URL("../../../../reference/iberia-witnesses.json", import.meta.url),
);
const POWER_FILE = /^public_power\.([a-z]{2})\.json$/;
const COUNTRY_OR_REGION = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;

interface Fixture {
  readonly path: string;
  readonly label: string;
  readonly kind: "power" | "frequency";
  readonly zone: string;
}

function findFixtures(dir: string): Fixture[] {
  if (!existsSync(dir)) return [];
  const found: Fixture[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findFixtures(full));
      continue;
    }
    const m = POWER_FILE.exec(entry.name);
    const folder = dir.split("/").pop() ?? "";
    if (m) {
      found.push({
        path: full,
        label: `${folder}/${entry.name}`,
        kind: "power",
        zone: (m[1] as string).toUpperCase(),
      });
    } else if (entry.name === "frequency.json") {
      // The recorded frequency series is measured in Germany (reference: DE-Freiburg).
      found.push({ path: full, label: `${folder}/${entry.name}`, kind: "frequency", zone: "DE" });
    }
  }
  return found.sort((a, b) => a.label.localeCompare(b.label));
}

const fixtures = findFixtures(FIXTURE_DIR);

interface Point {
  readonly t: number;
  readonly value: number | null;
}

function pointsOf(s: LevelSeries | IrregularSeries): Point[] {
  if (s.kind === "irregular") return s.points.map((p) => ({ t: p.t, value: p.value }));
  return s.values.map((v, i) => ({ t: s.from + i * s.step, value: v }));
}

function ok(result: AdapterResult<LevelWitness>) {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result;
}

function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1
    ? (s[mid] as number)
    : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

interface PowerInput {
  unix_seconds: number[];
  production_types: { name: string; data: (number | null)[] }[];
}

interface Reference {
  generated: { assumedOnsetUtc: string };
  energyCharts: {
    zone: string;
    series: Record<
      string,
      { medianBefore: number; minAfter: number; minOverNormal: number; missingAfter: number }
    >;
    frequency: { minHz: number; minAtUtc: number; secondsFromOnset: number; medianHz: number };
  };
}

const reference = readJson(REFERENCE_FILE) as Reference;
const onset = Date.parse(reference.generated.assumedOnsetUtc) / 1000;

function window(points: readonly Point[], from: number, to: number): Point[] {
  return points.filter((p) => p.t >= from && p.t < to);
}

describe("energy-charts contract: recorded fixtures", () => {
  it("finds fixtures in fixtures/energy-charts", () => {
    if (fixtures.length === 0) {
      throw new Error("No energy-charts fixtures found in fixtures/energy-charts");
    }
    expect(fixtures.some((f) => f.kind === "power")).toBe(true);
    expect(fixtures.some((f) => f.kind === "frequency")).toBe(true);
  });

  for (const fx of fixtures) {
    describe(fx.label, () => {
      const raw = readJson(fx.path);
      const result = ok(
        fx.kind === "power" ? parsePublicPower(raw, fx.zone) : parseFrequency(raw, fx.zone),
      );
      const { series } = result.witness;

      it("succeeds with valid zones, finite times and a balanced skip report", () => {
        expect(result.witness.kind).toBe("level");
        expect(series.length).toBeGreaterThan(0);
        for (const s of series) {
          expect(s.zone).toMatch(COUNTRY_OR_REGION);
          expect(s.zone).toBe(fx.zone);
          for (const p of pointsOf(s)) expect(Number.isFinite(p.t)).toBe(true);
        }
        const r = result.skipReport;
        expect(r.read).toBe(r.kept + r.skipped);
        expect(r.skipped).toBe(0);
        expect(r.kept).toBe(series.length);
      });

      it("keeps as many nulls in each output series as the matching input series has", () => {
        const inputs: { name: string; data: (number | null)[] }[] =
          fx.kind === "power"
            ? (raw as PowerInput).production_types
            : [{ name: "frequency", data: (raw as { data: (number | null)[] }).data }];
        expect(series.length).toBe(inputs.length);
        series.forEach((s, i) => {
          const input = inputs[i] as { name: string; data: (number | null)[] };
          expect(s.signal).toBe(input.name);
          const nullsIn = input.data.filter((v) => v === null).length;
          const nullsOut = pointsOf(s).filter((p) => p.value === null).length;
          expect(nullsOut).toBe(nullsIn);
        });
        if (fx.kind === "power") {
          const load = series.filter((s) => s.signal === "Load");
          expect(load.length).toBeGreaterThan(0);
        }
      });
    });
  }

  it("public_power.es.json: every series has 97 points 900 seconds apart (fixture fact)", () => {
    const fx = fixtures.find((f) => f.label.endsWith("public_power.es.json"));
    if (!fx) throw new Error("fixtures/energy-charts has no public_power.es.json");
    const raw = readJson(fx.path) as PowerInput;
    expect(raw.unix_seconds.length).toBe(97);
    for (let i = 1; i < raw.unix_seconds.length; i++) {
      expect((raw.unix_seconds[i] as number) - (raw.unix_seconds[i - 1] as number)).toBe(900);
    }
    for (const pt of raw.production_types) expect(pt.data.length).toBe(97);
    for (const s of ok(parsePublicPower(raw, "ES")).witness.series) {
      expect(s.kind).toBe("regular");
      expect(pointsOf(s).length).toBe(97);
      if (s.kind === "regular") expect(s.step).toBe(900);
    }
  });

  it("public_power.es.json: Load has at least one null (fixture fact)", () => {
    const fx = fixtures.find((f) => f.label.endsWith("public_power.es.json"));
    if (!fx) throw new Error("fixtures/energy-charts has no public_power.es.json");
    const load = ok(parsePublicPower(readJson(fx.path), "ES")).witness.series.filter(
      (s) => s.signal === "Load",
    );
    expect(load.length).toBeGreaterThan(0);
    for (const s of load) expect(pointsOf(s).some((p) => p.value === null)).toBe(true);
  });

  it("frequency.json: the series has 241 points one second apart (fixture fact)", () => {
    const fx = fixtures.find((f) => f.kind === "frequency");
    if (!fx) throw new Error("fixtures/energy-charts has no frequency.json");
    const raw = readJson(fx.path) as { unix_seconds: number[] };
    expect(raw.unix_seconds.length).toBe(241);
    for (let i = 1; i < raw.unix_seconds.length; i++) {
      expect((raw.unix_seconds[i] as number) - (raw.unix_seconds[i - 1] as number)).toBe(1);
    }
    const [s] = ok(parseFrequency(raw, "DE")).witness.series;
    expect(s?.kind).toBe("regular");
    if (s?.kind === "regular") expect(s.step).toBe(1);
  });

  it("reproduces the reference grid statistics from the parsed series", () => {
    const fx = fixtures.find((f) => f.label.endsWith("public_power.es.json"));
    if (!fx) throw new Error("fixtures/energy-charts has no public_power.es.json");
    expect(reference.energyCharts.zone).toBe("ES");
    const { series } = ok(parsePublicPower(readJson(fx.path), "ES")).witness;
    for (const [name, ref] of Object.entries(reference.energyCharts.series)) {
      const s = series.find((x) => x.signal === name);
      if (!s) throw new Error(`series ${name} missing`);
      const pts = pointsOf(s);
      const pre = window(pts, onset - 5 * 3600, onset - 1800)
        .map((p) => p.value)
        .filter((v): v is number => v !== null);
      const postAll = window(pts, onset - 1800, onset + 3 * 3600);
      const post = postAll.map((p) => p.value).filter((v): v is number => v !== null);
      expect(median(pre)).toBe(ref.medianBefore);
      expect(Math.min(...post)).toBe(ref.minAfter);
      expect(
        Math.abs(round3(Math.min(...post) / median(pre)) - ref.minOverNormal),
      ).toBeLessThanOrEqual(0.02);
      expect(postAll.filter((p) => p.value === null).length).toBe(ref.missingAfter);
    }
  });

  it("reproduces the reference frequency statistics from the parsed series", () => {
    const fx = fixtures.find((f) => f.kind === "frequency");
    if (!fx) throw new Error("fixtures/energy-charts has no frequency.json");
    const [s] = ok(parseFrequency(readJson(fx.path), "DE")).witness.series;
    if (!s) throw new Error("no frequency series");
    const pts = pointsOf(s).filter((p): p is { t: number; value: number } => p.value !== null);
    const minHz = Math.min(...pts.map((p) => p.value));
    const first = pts.find((p) => p.value === minHz) as { t: number; value: number };
    const ref = reference.energyCharts.frequency;
    expect(round3(minHz)).toBe(ref.minHz);
    expect(first.t).toBe(ref.minAtUtc);
    expect(first.t - onset).toBe(ref.secondsFromOnset);
    expect(Math.abs(round3(median(pts.map((p) => p.value))) - ref.medianHz)).toBeLessThanOrEqual(
      0.02,
    );
  });
});

describe("energy-charts contract: inline examples", () => {
  const power = (times: unknown, types: unknown, extra: object = {}) => ({
    unix_seconds: times,
    production_types: types,
    ...extra,
  });
  const freq = (times: unknown, data: unknown) => ({ unix_seconds: times, data });

  const cases: [
    string,
    (input: unknown, ctx?: { httpStatus: number }) => AdapterResult<LevelWitness>,
  ][] = [
    ["parsePublicPower", (i, c) => parsePublicPower(i, "ES", c)],
    ["parseFrequency", (i, c) => parseFrequency(i, "DE", c)],
  ];
  const valid: Record<string, string> = {
    parsePublicPower: JSON.stringify(power([1, 2], [{ name: "A", data: [1, 2] }])),
    parseFrequency: JSON.stringify(freq([1, 2], [50, 50.1])),
  };

  for (const [name, parse] of cases) {
    describe(name, () => {
      const text = valid[name] as string;

      it("returns malformed for text cut before its end", () => {
        const r = parse(text.slice(0, text.length - 5));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe("malformed");
      });

      it("returns malformed for text that is not JSON", () => {
        const r = parse("<html>not json</html>");
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe("malformed");
      });

      it("returns unexpected_shape for a wrong top-level shape", () => {
        for (const bad of [[1, 2], "just text".length, null, { other: 1 }]) {
          const r = parse(bad);
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
        }
      });

      it("returns source_error for a status outside 200 to 299, without body text", () => {
        const body = "SECRET-BODY-TEXT-xyz";
        const r = parse({ unix_seconds: [1], data: [1], note: body }, { httpStatus: 503 });
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.error.code).toBe("source_error");
          expect(r.error.message).toContain("503");
          expect(r.error.message).not.toContain(body);
        }
        const r2 = parse(text, { httpStatus: 404 });
        expect(r2.ok).toBe(false);
        if (!r2.ok) expect(r2.error.code).toBe("source_error");
      });

      it("gives no source_error when no status is passed or the status is 200", () => {
        expect(parse(text).ok).toBe(true);
        expect(parse(text, { httpStatus: 200 }).ok).toBe(true);
      });

      it("returns unexpected_shape for a repeated time", () => {
        const r = parse(
          name === "parsePublicPower"
            ? power([1, 2, 2], [{ name: "A", data: [1, 2, 3] }])
            : freq([1, 2, 2], [1, 2, 3]),
        );
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
      });

      it("returns unexpected_shape for a time that goes backwards", () => {
        const r = parse(
          name === "parsePublicPower"
            ? power([1, 3, 2], [{ name: "A", data: [1, 2, 3] }])
            : freq([1, 3, 2], [1, 2, 3]),
        );
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
      });

      it("returns unexpected_shape for empty or non-integer times", () => {
        for (const times of [[], [1.5, 2.5]]) {
          const r = parse(
            name === "parsePublicPower"
              ? power(times, [{ name: "A", data: times.map(() => 1) }])
              : freq(
                  times,
                  times.map(() => 1),
                ),
          );
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
        }
      });

      it("returns an irregular series for a non-constant step, keeping nulls", () => {
        const r = ok(
          parse(
            name === "parsePublicPower"
              ? power([10, 20, 35], [{ name: "A", data: [1, null, 3] }])
              : freq([10, 20, 35], [1, null, 3]),
          ),
        );
        const s = r.witness.series[0] as LevelSeries | IrregularSeries;
        expect(s.kind).toBe("irregular");
        expect(pointsOf(s)).toEqual([
          { t: 10, value: 1 },
          { t: 20, value: null },
          { t: 35, value: 3 },
        ]);
      });

      it("returns a regular series for a constant step", () => {
        const r = ok(parse(text));
        const s = r.witness.series[0] as LevelSeries | IrregularSeries;
        expect(s).toMatchObject({ kind: "regular", from: 1, step: 1 });
      });
    });
  }

  it("parsePublicPower skips a bad series under bad_series and counts it", () => {
    const r = ok(
      parsePublicPower(
        power(
          [1, 2],
          [
            { name: "", data: [1, 2] },
            { name: "Short", data: [1] },
            { name: "Text", data: [1, "x"] },
            { data: [1, 2] },
            "nope",
            { name: "Good", data: [1, 2] },
          ],
        ),
        "ES",
      ),
    );
    expect(r.witness.series.map((s) => s.signal)).toEqual(["Good"]);
    expect(r.skipReport.read).toBe(6);
    expect(r.skipReport.kept).toBe(1);
    expect(r.skipReport.skipped).toBe(5);
    expect(r.skipReport.byReason["bad_series"]).toBe(5);
  });

  it("parsePublicPower keeps duplicate names in input order", () => {
    const r = ok(
      parsePublicPower(
        power(
          [1, 2],
          [
            { name: "Solar", data: [1, 2] },
            { name: "Wind", data: [3, 4] },
            { name: "Solar", data: [5, 6] },
          ],
        ),
        "ES",
      ),
    );
    expect(r.witness.series.map((s) => s.signal)).toEqual(["Solar", "Wind", "Solar"]);
    expect(pointsOf(r.witness.series[0] as LevelSeries).map((p) => p.value)).toEqual([1, 2]);
    expect(pointsOf(r.witness.series[2] as LevelSeries).map((p) => p.value)).toEqual([5, 6]);
  });

  it("parseFrequency returns unexpected_shape when data does not match the times", () => {
    for (const data of [[1], [1, "x"], "text"]) {
      const r = parseFrequency(freq([1, 2], data), "DE");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("unexpected_shape");
    }
  });

  it("copies no deprecated field and stamps the zone argument on every series", () => {
    const r = ok(
      parsePublicPower(
        power([1, 2], [{ name: "A", data: [1, 2] }], { deprecated: "SECRET-DEPRECATED" }),
        "PT",
      ),
    );
    expect(JSON.stringify(r)).not.toContain("SECRET-DEPRECATED");
    expect(JSON.stringify(r)).not.toContain("deprecated");
    expect(r.witness.series.every((s) => s.zone === "PT")).toBe(true);
  });
});

describe("energy-charts registry-linked assertions", () => {
  it("registry signals equal the production types of public_power.es.json plus frequency", () => {
    const raw = JSON.parse(
      readFileSync(join(FIXTURE_DIR, "iberia", "public_power.es.json"), "utf8"),
    ) as {
      production_types: { name: string }[];
    };
    const names = raw.production_types.map((p) => p.name);
    const entry = findEntry("energy-charts");
    if (!entry) throw new Error("energy-charts is not in the registry");
    const registered = entry.signals.map((s) => s.signal);
    // The registry also carries production types seen only in other countries (PT, BA, CZ).
    for (const name of [...names, "frequency"]) expect(registered).toContain(name);
    expect(
      entry.signals.every(
        (s) => s.family === (s.signal === "frequency" ? "grid-frequency" : "grid"),
      ),
    ).toBe(true);
  });

  it("lookupSignal returns undefined for an unknown energy-charts signal", () => {
    expect(lookupSignal("energy-charts", "Not a production type")).toBeUndefined();
    expect(lookupSignal("energy-charts", "Nuclear")).toBeDefined();
  });
});
