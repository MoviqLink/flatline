// Property 5: No raw value of a witness that may not be stored. **Validates: Requirements 4.1,
// 4.2, 4.3, 9.4** IODA and RIPEstat payloads may not be stored (registry `storable: false`).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { Observation } from "@flatline/engine";
import { descriptorFor } from "../validate/detector-descriptors.ts";
import { windowStart } from "../validate/detector-bins.ts";
import { loadWindow } from "../validate/detector-sources.ts";
import { discoverEvent } from "../validate/fixture-discovery.ts";
import { buildBundle } from "./bundle.ts";
import { nodeFs } from "./node-fs.ts";
import { buildRecorded } from "./recorded.ts";
import { START, makeInput } from "./testkit.ts";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";

const numbersIn = (text: string): Set<number> =>
  new Set([...text.matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)].map((m) => Number(m[0])));

/** Raw values that no engine figure can equal by chance: not a share, a count or a time. */
const distinctive = (v: number): boolean =>
  Number.isFinite(v) &&
  (Math.abs(v) >= 2000 || (!Number.isInteger(v) && Math.abs(v) > 1)) &&
  Math.abs(v) < 1e9;

describe("no raw value of a witness that may not be stored", () => {
  it("the registry marks exactly IODA and RIPEstat as not storable", () => {
    expect(
      WITNESS_REGISTRY.filter((e) => !e.storable)
        .map((e) => e.id)
        .sort(),
    ).toEqual(["ioda", "ripestat"]);
  });

  it("P5: any IODA values fed to the engine never appear in the bundle", () => {
    const d = descriptorFor("ioda-active-probing", ["ioda"]);
    if (d === null) throw new Error("no IODA descriptor");
    const values = fc.array(fc.double({ min: 1000, max: 1e6, noNaN: true }), {
      minLength: 12,
      maxLength: 12,
    });
    fc.assert(
      fc.property(values, (vs) => {
        const base = makeInput({ bins: 12, probes: 4, darkFrom: 20, dark: 0, sensors: 0 });
        const zones = base.zones.map((z, zi) =>
          zi !== 0
            ? z
            : {
                ...z,
                descriptors: [...z.descriptors, d],
                observations: z.observations.map((list, i): Observation[] => [
                  ...list,
                  {
                    kind: "level",
                    family: d.family,
                    signal: "ping-slash24",
                    zone: z.zone,
                    bin: START + i * 300,
                    value: vs[i] as number,
                  },
                ]),
              },
        );
        const r = buildBundle({
          ...base,
          zones,
          ownerUrls: { ...base.ownerUrls, ioda: "https://ioda.inetintel.cc.gatech.edu/" },
        });
        if (!r.ok) throw new Error(r.error);
        const text = JSON.stringify(r.value);
        const seen = numbersIn(text);
        for (const v of vs) expect(seen.has(v)).toBe(false);
        const series = r.value.series["ES"]?.find((s) => s.family === d.family);
        // The engine gives no dark share for a level Family, so IODA has no series at all here;
        // where a series exists it carries no raw points and links to the owner.
        if (series !== undefined) {
          expect(series.rawPoints).toBeNull();
          expect(series.ownerUrl).toBe("https://ioda.inetintel.cc.gatech.edu/");
        }
        expect(r.value.results["ES"]?.[String(START)]?.witnesses.used).toBeDefined();
      }),
      { numRuns: 15 },
    );
  });

  it("the recorded bundles carry no raw IODA or RIPEstat value of the fixtures present", () => {
    const fs = nodeFs();
    const settings = committedSettings();
    const built = buildRecorded(
      fs,
      settings,
      attributionCounts(fs, settings.routesIntactThreshold),
    );
    const ev = { id: "iberia", assumedOnsetUtc: "2025-04-28T10:33:00Z", countries: ["ES", "PT"] };
    const w = loadWindow(fs, discoverEvent(fs, ev), 0);
    const raw: number[] = [];
    for (const z of ev.countries) {
      const d = w.data(z);
      for (const pts of d.ioda?.values() ?? []) raw.push(...pts.map((p) => p.v ?? NaN));
      if (d.routing?.source === "ripestat") raw.push(...d.routing.points.map((p) => p.v ?? NaN));
    }
    const inWindow = raw.filter(distinctive);
    if (inWindow.length === 0) return; // fixtures absent: nothing to leak, and the build named them
    const iberia = built.find((b) => b.entry.id === "iberia");
    expect(iberia?.entry.missingWitnesses).not.toContain("ioda");
    const seen = numbersIn(iberia?.fitted.text ?? "");
    const leaked = inWindow.filter((v) => seen.has(v));
    expect(leaked).toEqual([]);
    expect(windowStart(1_745_836_380, 0) % 300).toBe(0);
  });
});
