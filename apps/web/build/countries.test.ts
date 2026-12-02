// @vitest-environment node
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Topology } from "topojson-specification";
import {
  MAX_BYTES,
  buildMeta,
  convert,
  fit,
  main,
  roundRing,
  type CountryCollection,
  type Lookup,
} from "./countries.ts";

const require = createRequire(import.meta.url);
const lookup = JSON.parse(
  readFileSync(new URL("./iso-numeric-to-alpha2.json", import.meta.url), "utf8"),
) as Lookup;

// Three squares, no transform. Ids 724 (ES), 620 (PT) and 999 (unknown).
const square = (x: number, y: number): number[][] => [
  [x, y],
  [x + 1, y],
  [x + 1, y + 1],
  [x, y + 1],
  [x, y],
];
const fixture: Topology = {
  type: "Topology",
  arcs: [square(0, 0), square(2, 0), square(4, 0)],
  objects: {
    countries: {
      type: "GeometryCollection",
      geometries: [
        { type: "Polygon", id: "724", arcs: [[0]], properties: { name: "Spain" } },
        { type: "Polygon", id: "620", arcs: [[1]], properties: { name: "Portugal" } },
        { type: "Polygon", id: "999", arcs: [[2]], properties: { name: "Nowhere" } },
      ],
    },
  },
};

describe("convert", () => {
  it("keys features by alpha-2, logs and omits an unknown numeric id", () => {
    const lines: string[] = [];
    const out = convert(fixture, lookup, (l) => lines.push(l));
    expect(out.features.map((f) => f.properties.iso2)).toEqual(["ES", "PT"]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("999");
    expect(lines[0]).toContain("Nowhere");
  });
});

describe("roundRing", () => {
  it("keeps a closed ring of at least four positions", () => {
    const r = roundRing(
      [
        [0.0004, 0],
        [1.0004, 0],
        [1, 1.0004],
        [0.0001, 0.0002],
      ],
      2,
    );
    expect(r).not.toBeNull();
    expect(r?.length).toBeGreaterThanOrEqual(4);
    expect(r?.[0]).toEqual(r?.[r.length - 1]);
  });
  it("drops a ring that collapses", () => {
    expect(
      roundRing(
        [
          [0, 0],
          [0.001, 0.001],
          [0.002, 0],
          [0, 0],
        ],
        1,
      ),
    ).toBeNull();
  });
});

describe("real world-atlas input", () => {
  const topology = JSON.parse(
    readFileSync(require.resolve("world-atlas/countries-110m.json"), "utf8"),
  ) as Topology;
  const converted = convert(topology, lookup, () => undefined);
  const { json, collection } = fit(converted);
  it("fits under 400 KB", () => {
    expect(Buffer.byteLength(json)).toBeLessThan(MAX_BYTES);
  });
  it("holds ES, PT, FR and CL, each with valid closed rings", () => {
    const codes = new Set(collection.features.map((f) => f.properties.iso2));
    for (const c of ["ES", "PT", "FR", "CL"]) expect(codes.has(c)).toBe(true);
    for (const f of collection.features) {
      const polys =
        f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const rings of polys) {
        for (const ring of rings) {
          expect(ring.length).toBeGreaterThanOrEqual(4);
          expect(ring[0]).toEqual(ring[ring.length - 1]);
        }
      }
    }
  });
  it("has unique codes", () => {
    const codes = collection.features.map((f) => f.properties.iso2);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("fit", () => {
  it("lowers precision until the size fits", () => {
    const topology = JSON.parse(
      readFileSync(require.resolve("world-atlas/countries-110m.json"), "utf8"),
    ) as Topology;
    const c: CountryCollection = convert(topology, lookup, () => undefined);
    const fine = fit(c, MAX_BYTES);
    const tight = fit(c, Buffer.byteLength(fine.json) - 1);
    expect(tight.decimals).toBeLessThan(fine.decimals);
  });
});

describe("main", () => {
  it("writes the shapes and a meta file naming script and inputs", () => {
    const root = mkdtempSync(join(tmpdir(), "countries-"));
    try {
      const build = join(root, "build");
      // main reads the lookup from <root>/build; copy it there
      const fs = require("node:fs") as typeof import("node:fs");
      fs.mkdirSync(build);
      fs.copyFileSync(
        new URL("./iso-numeric-to-alpha2.json", import.meta.url),
        join(build, "iso-numeric-to-alpha2.json"),
      );
      main(root);
      const meta = JSON.parse(
        readFileSync(join(root, ".cache/generated/countries.geo.meta.json"), "utf8"),
      ) as ReturnType<typeof buildMeta>;
      expect(meta.generatedBy).toBe("apps/web/build/countries.ts");
      expect(meta.inputs.topology).toBe("world-atlas/countries-110m.json");
      expect(meta.inputs.lookup).toBe("apps/web/build/iso-numeric-to-alpha2.json");
      expect(meta.inputs.worldAtlasVersion).toMatch(/^\d+\.\d+\.\d+/);
      const geo = JSON.parse(
        readFileSync(join(root, ".cache/generated/countries.geo.json"), "utf8"),
      ) as CountryCollection;
      expect(geo.features.length).toBe(meta.featureCount);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
