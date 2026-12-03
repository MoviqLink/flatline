import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { Observation } from "@flatline/engine";
import { buildBundle } from "../build-catalog/bundle.ts";
import { START, makeInput } from "../build-catalog/testkit.ts";
import { descriptorFor } from "../validate/detector-descriptors.ts";
import { buildFiles } from "./build-files.ts";
import { liveWindow } from "./fetch-window.ts";
import type { BuildInput } from "../build-catalog/types.ts";
import { findRestricted, restrictedValues } from "./no-raw.ts";

const ioda = descriptorFor("ioda-active-probing", ["ioda"]);
if (ioda === null) throw new Error("no IODA descriptor");

// Feature: live-reading, Property 9: no restricted value ever reaches a written file
// **Validates: Requirements 5.7, 5.8**
describe("no raw value of a witness that may not be stored", () => {
  it("the registry marks IODA and RIPEstat as not storable", () => {
    expect(
      WITNESS_REGISTRY.filter((e) => !e.storable)
        .map((e) => e.id)
        .sort(),
    ).toEqual(["ioda", "ripestat"]);
  });

  it("the check finds a restricted value in any file and passes a clean set", () => {
    fc.assert(
      fc.property(fc.double({ min: 2000, max: 1e6, noNaN: true }), fc.string(), (v, noise) => {
        const clean = new Map([["a", `{"x":0.5,"y":"${noise.replace(/\d/g, "")}"}`]]);
        expect(findRestricted(clean, [v])).toBeNull();
        const dirty = new Map([...clean, ["b", `{"leak":${String(v)}}`]]);
        expect(findRestricted(dirty, [v])).toBe("b");
      }),
      { numRuns: 200 },
    );
  });

  it("IODA values fed to the engine are in no file of the reading", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 1000, max: 1e6, noNaN: true }), { minLength: 12, maxLength: 12 }),
        (vs) => {
          const base = makeInput({ bins: 12, probes: 4, darkFrom: 20, dark: 0, sensors: 0 });
          const zones = base.zones.map((z, zi) =>
            zi !== 0
              ? z
              : {
                  ...z,
                  descriptors: [...z.descriptors, ioda],
                  observations: z.observations.map((list, i): Observation[] => [
                    ...list,
                    {
                      kind: "level",
                      family: ioda.family,
                      signal: "ping-slash24",
                      zone: z.zone,
                      bin: START + i * 300,
                      value: vs[i] as number,
                    },
                  ]),
                },
          );
          const lastBin = START + 11 * 300;
          const input = {
            ...base,
            zones,
            kind: "live" as const,
            name: "Live reading, test",
            generatedAt: "2026-12-03T10:00:00Z",
            ownerUrls: { ...base.ownerUrls, ioda: "https://ioda.inetintel.cc.gatech.edu/" },
          };
          const b = buildBundle(input);
          if (!b.ok) throw new Error(b.error);
          const window = {
            ...liveWindow(lastBin + 300),
            start: START,
            end: lastBin + 300,
            lastBin,
          };
          const r = buildFiles({
            bundle: b.value,
            input,
            window,
            now: lastBin + 400,
            results: [],
            previous: null,
            refresh: false,
          });
          if (!r.ok) throw new Error(r.error);
          const restricted = restrictedValues(input);
          expect(restricted.length).toBeGreaterThan(0);
          expect(findRestricted(r.value.files, restricted)).toBeNull();
        },
      ),
      { numRuns: 40 },
    );
  });

  it("a date, a font size or a colour is not a figure; the same value as data is found", () => {
    const restricted = [2053, 1.75, 7381];
    const noFigure = new Map([
      [
        "a.json",
        String.raw`{"generatedAt":"2053-12-03T10:00:00Z","d":"2053-12-03 10:00","t":"10:00:53"}`,
      ],
      ["b.html", "<style>h1{font-size:1.75rem;color:#5B7381}</style><p>ok</p>"],
    ]);
    expect(findRestricted(noFigure, restricted)).toBeNull();
    for (const v of restricted) {
      expect(findRestricted(new Map([["j.json", '{"x":' + String(v) + "}"]]), [v])).toBe("j.json");
      expect(findRestricted(new Map([["h.html", "<p>" + String(v) + " MW</p>"]]), [v])).toBe(
        "h.html",
      );
    }
  });

  it("a value that a storable witness also produced is not restricted", () => {
    const level = (family: string, value: number) => ({
      kind: "level" as const,
      family,
      bin: 0,
      value,
    });
    const input = {
      zones: [
        {
          observations: [
            [
              level("ioda-active-probing", 41234),
              level("ioda-active-probing", 3017),
              level("ioda-active-probing", 51234.5),
              level("grid", 41234),
              {
                kind: "device" as const,
                family: "ripe-atlas-probes",
                zone: "XX",
                bin: 0,
                n: 3017,
                silentDeviceIds: [],
              },
            ],
          ],
        },
      ],
    } as unknown as BuildInput;
    expect(restrictedValues(input)).toEqual([51234.5]);
  });
});
