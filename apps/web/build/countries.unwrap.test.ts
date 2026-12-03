// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { unwrapRing, type CountryCollection } from "./countries.ts";

const lon = fc.double({ min: -180, max: 180, noNaN: true });
const ring = fc.array(fc.tuple(lon, fc.double({ min: -90, max: 90, noNaN: true })), {
  minLength: 4,
  maxLength: 30,
});
// Points near the antimeridian, as in a ring of Fiji or Chukotka.
const near = fc.array(
  fc.tuple(
    fc.oneof(
      fc.double({ min: 150, max: 180, noNaN: true }),
      fc.double({ min: -180, max: -150, noNaN: true }),
    ),
    fc.double({ min: -90, max: 90, noNaN: true }),
  ),
  { minLength: 4, maxLength: 30 },
);
const jumps = (r: number[][]): number =>
  r.slice(1).filter((p, i) => Math.abs((p[0] as number) - ((r[i] as number[])[0] as number)) > 180)
    .length;

describe("unwrapRing", () => {
  it("keeps the points and adds 0 or 360 to a longitude", () => {
    fc.assert(
      fc.property(ring, (r) => {
        const out = unwrapRing(r);
        expect(out).toHaveLength(r.length);
        out.forEach((p, i) => {
          const q = r[i] as number[];
          expect([q[0], (q[0] as number) + 360]).toContain(p[0]);
          expect(p[1]).toBe(q[1]);
        });
      }),
    );
  });
  it("leaves no jump over 180 degrees in a ring that had two", () => {
    fc.assert(
      fc.property(near, (r) => {
        fc.pre(jumps(r) >= 2 && jumps(r) % 2 === 0);
        expect(jumps(unwrapRing(r))).toBe(0);
      }),
    );
  });
  it("leaves a ring with one jump as it is", () => {
    const r = [
      [170, 80],
      [-170, 80],
      [-170, 85],
      [170, 85],
      [170, 80],
    ];
    expect(jumps(r)).toBe(2);
    const one = [
      [170, 80],
      [-170, 80],
      [-160, 85],
    ];
    expect(unwrapRing(one)).toEqual(one);
  });
});

const built = new URL("../.cache/generated/countries.geo.json", import.meta.url);
describe.skipIf(!existsSync(built))("the built countries file", () => {
  it("has no ring of RU or FJ with two consecutive points over 180 degrees apart", () => {
    const c = JSON.parse(readFileSync(built, "utf8")) as CountryCollection;
    for (const f of c.features.filter((x) => ["RU", "FJ"].includes(x.properties.iso2))) {
      const polys =
        f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const rings of polys) for (const r of rings) expect(jumps(r)).toBe(0);
    }
  });
});
