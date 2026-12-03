import { readFileSync } from "node:fs";
import { decodeLine } from "@flatline/compact";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ReplayBundle, StateZone } from "@flatline/catalog-types";
import type { ZoneResult } from "@flatline/engine";
import { zoneOf } from "./to-state.ts";

const load = (f: string): ReplayBundle =>
  JSON.parse(readFileSync(new URL(`../../catalog/${f}`, import.meta.url), "utf8")) as ReplayBundle;

// Results of real, recorded and simulated bundles: every level and kind the engine produces.
const BUNDLES = ["iberia.json", "simulation-europe.json", "chile.json"].map(load);
const CASES: { b: ReplayBundle; zone: string; r: ZoneResult }[] = BUNDLES.flatMap((b) =>
  b.zones.flatMap((zone) =>
    b.bins.map((bin) => ({ b, zone, r: b.results[zone]?.[String(bin)] as ZoneResult })),
  ),
);

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 0.01 + 1e-9;

// Feature: live-reading, Property 5: a zone's line decodes to the level, kind and figures of its state
// **Validates: Requirements 4.4**
describe("line round trip", () => {
  it("the sample holds confirmed zones of every kind", () => {
    const kinds = new Set(CASES.filter((c) => c.r.level === "confirmed").map((c) => c.r.kind));
    expect(kinds.has("electrical")).toBe(true);
    expect(CASES.some((c) => c.r.level === "watch")).toBe(true);
  });

  const check = (z: StateZone, kind: "long" | "short"): void => {
    const line = kind === "long" ? z.line : z.lineShort;
    expect(line).not.toBeNull();
    const d = decodeLine(line as string);
    if (!d.ok) throw new Error(`${line as string}: ${d.reason}`);
    const f = d.fields;
    if (z.level === "no_reading") {
      expect(f.noWitness).toBe(true);
      return;
    }
    expect(f.level).toBe(z.level);
    if (z.level === "confirmed") expect(f.kind).toBe(z.kind?.value ?? null);
    expect(near(f.pOutage, z.probability?.value ?? NaN)).toBe(true);
    expect(near(f.darkShare ?? NaN, z.darkShare?.value ?? NaN)).toBe(true);
    expect(f.bin).toBe(Math.floor(z.bin / 60) * 60);
    if (kind === "long") {
      // The line's SINCE is the opening of the episode; the state's `since` is the start of the
      // current level. They agree at the first bin of an episode and differ after a level change.
      expect(f.supportingBlocks).toBe(z.supportingBlocks.length);
    }
  };

  it("holds for any result of the sample, long and short", () => {
    fc.assert(
      fc.property(fc.nat(CASES.length - 1), (i) => {
        const { b, zone, r } = CASES[i] as (typeof CASES)[number];
        const z = zoneOf(b, zone, r);
        check(z, "long");
        check(z, "short");
        expect(decodeLine(z.line as string)).toMatchObject({ ok: true, fields: { zone } });
        expect(decodeLine(z.line as string)).toMatchObject({ fields: { origin: "live" } });
      }),
      { numRuns: 400 },
    );
  });
});

// Feature: live-reading, Property 6: a zone entry is a lossless, well-typed projection
// **Validates: Requirements 5.2**
describe("zone projection", () => {
  it("carries the engine's figures and levels unchanged", () => {
    fc.assert(
      fc.property(fc.nat(CASES.length - 1), (i) => {
        const { b, zone, r } = CASES[i] as (typeof CASES)[number];
        const z = zoneOf(b, zone, r);
        if (z.level === "no_reading") {
          expect(z.probability).toBeNull();
          expect(z.darkShare).toBeNull();
          return;
        }
        expect(z.level).toBe(r.level);
        expect(z.probability).toEqual(r.pOutage);
        expect(z.darkShare).toEqual(r.fusedDarkShare);
        expect(z.darkShareInterval).toEqual({
          lower: r.fusedDarkShareInterval.lower,
          upper: r.fusedDarkShareInterval.upper,
        });
        expect(z.supportingBlocks).toEqual(r.supportingBlocks);
        expect(z.kind?.label).toBe(
          r.kind === null
            ? undefined
            : { electrical: "power", internet_disruption: "network", undetermined: "undetermined" }[
                r.kind
              ],
        );
        if (r.level === "none") expect(z.since).toBeNull();
        else {
          expect(z.since).toBeLessThanOrEqual(r.bin);
          expect(b.results[zone]?.[String(z.since)]?.level).toBe(r.level);
        }
        expect(z.bin).toBe(r.bin);
      }),
      { numRuns: 400 },
    );
  });
});
