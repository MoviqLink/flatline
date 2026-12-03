import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findEntry } from "../registry/witness-registry.js";
import type { RegistryEntry } from "../registry/witness-registry.js";
import { creditLineFor, parseDemand } from "./adapter.js";
import type { REEWitness } from "./adapter.js";
import type { AdapterResult, IrregularSeries } from "../types.js";

// Contract test against the recorded Red Eléctrica payloads in fixtures/ree/.
// Fixture facts come from the files and from reference/iberia-witnesses.json.
// The registry-linked creditLineFor assertions belong to task 6.5.

const fixturesRoot = fileURLToPath(new URL("../../../../fixtures/ree/", import.meta.url));
const referencePath = fileURLToPath(
  new URL("../../../../reference/iberia-witnesses.json", import.meta.url),
);

const reference = JSON.parse(readFileSync(referencePath, "utf8")) as {
  redElectrica: { zone: string; lastUpdate: string };
};
const ZONE = reference.redElectrica.zone;

function findDemandFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findDemandFiles(full));
    else if (entry.name === "demand.json") found.push(full);
  }
  return found.sort();
}

const demandFiles = findDemandFiles(fixturesRoot);

const LAST_UPDATE = "2025-12-02T12:13:03.000+01:00";

const row = (timestamp: unknown, real?: unknown, forecast?: unknown, scheduled?: unknown) => {
  const r: Record<string, unknown> = { timestamp };
  if (real !== undefined) r["real"] = real;
  if (forecast !== undefined) r["forecast"] = forecast;
  if (scheduled !== undefined) r["scheduled"] = scheduled;
  return r;
};

const body = (values: unknown[], extra: Record<string, unknown> = {}) => ({
  source: "Red Eléctrica de España",
  indicator: "Demanda nacional en tiempo real",
  lastUpdate: LAST_UPDATE,
  unit: "MW",
  values,
  ...extra,
});

function ok(result: AdapterResult<REEWitness>) {
  if (!result.ok) throw new Error(`expected success, got ${result.error.code}`);
  return result;
}

function failCode(result: AdapterResult<REEWitness>): string {
  if (result.ok) throw new Error("expected a failure");
  return result.error.code;
}

function pts(result: AdapterResult<REEWitness>, signal: string) {
  const s = ok(result).witness.series.find((x) => x.signal === signal);
  if (!s || s.kind !== "irregular") throw new Error(`no irregular series ${signal}`);
  return s.points;
}

describe("ree contract (recorded fixtures)", () => {
  it("has at least one demand.json in fixtures/ree", () => {
    if (demandFiles.length === 0) {
      throw new Error("No demand.json found under fixtures/ree. These fixtures are committed.");
    }
    expect(demandFiles.length).toBeGreaterThan(0);
  });

  for (const file of demandFiles) {
    const label = file.slice(fixturesRoot.length);
    it(`parses ${label}`, () => {
      const raw = JSON.parse(readFileSync(file, "utf8")) as { values: { timestamp: number }[] };
      const result = ok(parseDemand(raw, ZONE));
      const w = result.witness;

      expect(w.certainty).toBe("official");
      expect(w.lastUpdate).toBe(reference.redElectrica.lastUpdate);
      expect(w.series.map((s) => s.signal)).toEqual(["real", "forecast", "scheduled"]);

      for (const s of w.series) {
        expect(s.zone).toMatch(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/);
        expect(s.kind).toBe("irregular");
        for (const p of (s as IrregularSeries).points) expect(Number.isFinite(p.t)).toBe(true);
      }

      const r = result.skipReport;
      expect(r.read).toBe(r.kept + r.skipped);
      expect(r.read).toBe(raw.values.length);

      // Fixture facts (Requirement 11.18), read off the parsed file.
      const real = pts(result, "real");
      expect(real).toHaveLength(raw.values.length);
      expect(real.length).toBe(181);
      for (let i = 1; i < real.length; i++) {
        expect((real[i]?.t ?? 0) - (real[i - 1]?.t ?? 0)).toBe(300);
      }
      for (const p of real) expect(typeof p.value).toBe("number");
    });
  }
});

describe("parseDemand inline examples", () => {
  it("returns malformed for text cut before its end", () => {
    const text = JSON.stringify(body([row(1745827200, 1)]));
    expect(failCode(parseDemand(text.slice(0, text.length - 8), ZONE))).toBe("malformed");
  });

  it("returns malformed for non-JSON text", () => {
    expect(failCode(parseDemand("<html>Bad gateway</html>", ZONE))).toBe("malformed");
  });

  it("returns unexpected_shape for a wrong top level", () => {
    for (const input of [null, 42, [], {}, { values: "x" }, { lastUpdate: LAST_UPDATE }]) {
      expect(failCode(parseDemand(input, ZONE))).toBe("unexpected_shape");
    }
  });

  it("returns unexpected_shape for a missing or invalid lastUpdate", () => {
    const missing = { values: [row(1745827200, 1)] };
    expect(failCode(parseDemand(missing, ZONE))).toBe("unexpected_shape");
    for (const bad of [42, null, "yesterday", "2025-12-02T12:13:03", "2025-13-45T99:00:00+01:00"]) {
      const r = parseDemand(body([row(1745827200, 1)], { lastUpdate: bad }), ZONE);
      expect(failCode(r)).toBe("unexpected_shape");
    }
  });

  it("returns source_error for a bad HTTP status without body text", () => {
    const secret = "SECRET-BODY-TEXT";
    const r = parseDemand(`<html>${secret}</html>`, ZONE, { httpStatus: 503 });
    expect(failCode(r)).toBe("source_error");
    if (!r.ok) {
      expect(r.error.message).toContain("503");
      expect(r.error.message).not.toContain(secret);
    }
    const r2 = parseDemand(body([row(1, 1)], { note: secret }), ZONE, { httpStatus: 404 });
    expect(failCode(r2)).toBe("source_error");
    if (!r2.ok) expect(r2.error.message).not.toContain(secret);
  });

  it("gives no source_error when no status is passed or the status is 2xx", () => {
    const b = body([row(1745827200, 1)]);
    expect(parseDemand(b, ZONE).ok).toBe(true);
    expect(parseDemand(b, ZONE, { httpStatus: 200 }).ok).toBe(true);
  });

  it("returns unexpected_shape for a repeated timestamp", () => {
    const r = parseDemand(body([row(1000, 1), row(1300, 2), row(1300, 3)]), ZONE);
    expect(failCode(r)).toBe("unexpected_shape");
  });

  it("returns unexpected_shape for a timestamp that goes backwards", () => {
    const r = parseDemand(body([row(1000, 1), row(1600, 2), row(1300, 3)]), ZONE);
    expect(failCode(r)).toBe("unexpected_shape");
  });

  it("skips bad rows under bad_row and counts them", () => {
    const r = ok(
      parseDemand(
        body([
          row(1000, 1),
          row(undefined, 1),
          row(1.5, 1),
          row("1300", 1),
          row(1300, "x"),
          row(1600, 1, "y"),
          row(1900, 1, 2, {}),
          "garbage",
          null,
          row(2200, 5),
        ]),
        ZONE,
      ),
    );
    expect(r.skipReport).toEqual({ read: 10, kept: 2, skipped: 8, byReason: { bad_row: 8 } });
    expect(pts(r, "real").map((p) => p.t)).toEqual([1000, 2200]);
  });

  it("keeps null and absent values as null, never zero", () => {
    const r = ok(
      parseDemand(body([row(1000, null, 5, undefined), row(1300, 7, null), row(1600)]), ZONE),
    );
    expect(pts(r, "real")).toEqual([
      { t: 1000, value: null },
      { t: 1300, value: 7 },
      { t: 1600, value: null },
    ]);
    expect(pts(r, "forecast").map((p) => p.value)).toEqual([5, null, null]);
    expect(pts(r, "scheduled").map((p) => p.value)).toEqual([null, null, null]);
  });

  it("copies values exactly as published", () => {
    const r = ok(parseDemand(body([row(1000, 27576.123456, 0, -3)]), ZONE));
    expect(pts(r, "real")[0]?.value).toBe(27576.123456);
    expect(pts(r, "forecast")[0]?.value).toBe(0);
    expect(pts(r, "scheduled")[0]?.value).toBe(-3);
  });

  it("keeps rows in arrival order and builds no grid", () => {
    const r = ok(parseDemand(body([row(1000, 1), row(1300, 2), row(5000, 3)]), ZONE));
    for (const signal of ["real", "forecast", "scheduled"]) {
      expect(pts(r, signal).map((p) => p.t)).toEqual([1000, 1300, 5000]);
    }
    expect(r.witness.series.every((s) => s.kind === "irregular")).toBe(true);
  });

  it("passes lastUpdate through unaltered and sets certainty official", () => {
    const r = ok(parseDemand(body([row(1000, 1)]), ZONE));
    expect(r.witness.lastUpdate).toBe(LAST_UPDATE);
    expect(r.witness.certainty).toBe("official");
  });

  it("copies no source, indicator or unit", () => {
    const r = ok(parseDemand(body([row(1000, 1, 2, 3)]), ZONE));
    const text = JSON.stringify(r.witness);
    for (const word of ["Red Eléctrica", "Demanda nacional", "indicator", '"unit"', "MW"]) {
      expect(text).not.toContain(word);
    }
    for (const s of r.witness.series) {
      expect(Object.keys(s).sort()).toEqual(["kind", "points", "signal", "zone"]);
    }
  });

  it("reads JSON text as well as parsed JSON", () => {
    const b = body([row(1000, 1, 2, 3)]);
    expect(parseDemand(JSON.stringify(b), ZONE)).toEqual(parseDemand(b, ZONE));
  });
});

describe("ree registry-linked assertions", () => {
  const witnessOf = (file: string): REEWitness => {
    const r = parseDemand(JSON.parse(readFileSync(file, "utf8")), ZONE);
    return ok(r).witness;
  };

  it("creditLineFor holds the lastUpdate date and no <date> placeholder", () => {
    const entry = findEntry("ree");
    if (!entry) throw new Error("ree is not in the registry");
    const file = demandFiles[0];
    if (!file) throw new Error("No demand.json found under fixtures/ree.");
    const line = creditLineFor(entry, witnessOf(file));
    expect(line).toContain(reference.redElectrica.lastUpdate);
    expect(line).not.toContain("<date>");
  });

  it("works with another entry whose credit line holds <date>", () => {
    const file = demandFiles[0];
    if (!file) throw new Error("No demand.json found under fixtures/ree.");
    const other: RegistryEntry = {
      id: "ree",
      kind: "level",
      signals: [{ signal: "real", family: "grid", evidence: true }],
      creditLine: "Source: Another operator. Last updated <date>",
      maxAgeSeconds: 900,
      storable: true,
    };
    const line = creditLineFor(other, witnessOf(file));
    expect(line).toBe(
      `Source: Another operator. Last updated ${reference.redElectrica.lastUpdate}`,
    );
  });
});

describe("ree realDemand reference values (Grid statistics procedure)", () => {
  const full = JSON.parse(readFileSync(referencePath, "utf8")) as {
    generated: { assumedOnsetUtc: string };
    redElectrica: {
      realDemand: {
        medianBefore: number;
        minAfter: number;
        minOverNormal: number;
        missingAfter: number;
      };
    };
  };
  const onset = Date.parse(full.generated.assumedOnsetUtc) / 1000;
  const expected = full.redElectrica.realDemand;

  const median = (xs: readonly number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 === 1
      ? (s[mid] as number)
      : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
  };

  it("reproduces medianBefore, minAfter, minOverNormal and missingAfter", () => {
    const file = demandFiles[0];
    if (!file) throw new Error("No demand.json found under fixtures/ree.");
    const real = pts(parseDemand(JSON.parse(readFileSync(file, "utf8")), ZONE), "real");

    const pre: number[] = [];
    const post: (number | null)[] = [];
    for (const p of real) {
      if (p.t >= onset - 5 * 3600 && p.t < onset - 1800) {
        if (p.value !== null) pre.push(p.value);
      } else if (p.t >= onset - 1800 && p.t < onset + 3 * 3600) {
        post.push(p.value);
      }
    }
    const postValues = post.filter((v): v is number => v !== null);
    expect(pre.length).toBeGreaterThan(0);
    expect(postValues.length).toBeGreaterThan(0);

    const got = {
      medianBefore: median(pre),
      minAfter: Math.min(...postValues),
      missingAfter: post.length - postValues.length,
    };
    const ratio = got.medianBefore === 0 ? null : got.minAfter / got.medianBefore;
    console.log(
      `realDemand expected/got: medianBefore ${expected.medianBefore}/${got.medianBefore}, ` +
        `minAfter ${expected.minAfter}/${got.minAfter}, minOverNormal ${expected.minOverNormal}/${ratio}, ` +
        `missingAfter ${expected.missingAfter}/${got.missingAfter}`,
    );

    expect(got.medianBefore).toBe(expected.medianBefore);
    expect(got.minAfter).toBe(expected.minAfter);
    expect(got.missingAfter).toBe(expected.missingAfter);
    expect(ratio).not.toBeNull();
    expect(Math.abs((ratio as number) - expected.minOverNormal)).toBeLessThanOrEqual(0.02);
  });
});
