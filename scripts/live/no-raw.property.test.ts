import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { BuildInput } from "../build-catalog/types.ts";
import { SCALE_CHECK, findLeak, findRestricted, restrictedValues } from "./no-raw.ts";
import { filesOf, liveInput } from "./run-testkit.ts";

// Test only: `firstOnly` hides every match, so that buildFiles returns its first build alone.
const sw = vi.hoisted(() => ({ firstOnly: false }));
vi.mock("./no-raw.ts", async (actual) => {
  const m = await actual<typeof import("./no-raw.ts")>();
  const findRestricted: typeof m.findRestricted = (f, r) =>
    sw.firstOnly ? null : m.findRestricted(f, r);
  return { ...m, findRestricted };
});
const IODA_RUN = Array.from({ length: 12 }, (_, i) => 5000 + i);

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
          const input = liveInput(vs);
          const r = filesOf(input);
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

  it("an IODA value equal to a constant of the file builds, to the bytes of a first build alone", () => {
    const input = liveInput(IODA_RUN.map((v, i) => (i === 5 ? 2700 : v)));
    const r = filesOf(input);
    if (!r.ok) throw new Error(r.error);
    expect(findRestricted(r.value.files, restrictedValues(input))).toBe("api/v1/state.json");
    sw.firstOnly = true;
    try {
      expect(filesOf(input)).toEqual(r);
    } finally {
      sw.firstOnly = false;
    }
  });

  it("a value that moves with the factor, or whose place is missing, is a leak", () => {
    const quiet = fc.string({ maxLength: 40 }).map((s) => s.replace(/[\d#]/g, ""));
    const cases = fc.tuple(
      fc.double({ min: 2000, max: 1e6, noNaN: true }),
      quiet,
      quiet,
      fc.boolean(),
    );
    fc.assert(
      fc.property(cases, ([v, pre, post, json]) => {
        const file = (x: number): string =>
          json ? JSON.stringify({ a: pre, z: [{ x }], b: post }) : `${pre} ${String(x)} ${post}`;
        const first = new Map([["f", file(v)]]);
        expect(findRestricted(first, [v])).toBe("f");
        expect(findLeak(first, new Map([["f", file(v)]]), [v])).toBeNull();
        expect(findLeak(first, new Map([["f", file(v * SCALE_CHECK)]]), [v])).toBe("f");
        expect(findLeak(first, new Map([["f", json ? "{}" : pre]]), [v])).toBe("f");
        expect(findLeak(first, new Map([["g", file(v)]]), [v])).toBe("f");
        expect(findLeak(first, null, [v])).toBe("f");
      }),
      { numRuns: 200 },
    );
  });
});
