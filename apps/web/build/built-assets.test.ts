// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { satelliteDimensions } from "../../../scripts/live/satellite-png.ts";
import {
  isSatelliteArea,
  NIGHT_THUMBNAIL,
  satelliteSize,
} from "../../../scripts/live/satellite-source.ts";
import { checkBuiltAssets } from "./built-assets.ts";
import { firstLoadFiles, isLazy } from "./sizes.ts";
import { writeTerritoryIndex } from "./territory-index.ts";
import { readAtlasIndex } from "../src/pages/devices/world-atlas-data.js";

let site: string;
beforeEach(() => {
  site = mkdtempSync(join(tmpdir(), "flatline-assets-"));
  mkdirSync(join(site, "hero"));
  mkdirSync(join(site, "assets"));
});
afterEach(() => rmSync(site, { recursive: true, force: true }));

const put = (name: string, size = 10): void => writeFileSync(join(site, name), "x".repeat(size));

it("publishes the world atlas counts from individual positions in the country snapshots", () => {
  const root = join(site, "territory/v1");
  mkdirSync(join(root, "countries"), { recursive: true });
  const cutoffAt = 1796328000;
  const snapshot = (countryCode: string, precisions: string[]) =>
    writeFileSync(
      join(root, "countries", countryCode + ".json"),
      JSON.stringify({
        schemaVersion: 1,
        cutoffAt,
        countryCode,
        nodes: precisions.map((locationPrecision) => ({ locationPrecision })),
      }),
    );
  snapshot("ES", ["published-probe", "published-station", "published-sensor", "approximate-cell"]);
  snapshot("PT", ["approximate-cell"]);
  writeTerritoryIndex(site);
  expect(readAtlasIndex(JSON.parse(readFileSync(join(root, "index.json"), "utf8")))).toEqual({
    cutoffAt,
    countries: [
      { countryCode: "ES", individuals: 3 },
      { countryCode: "PT", individuals: 0 },
    ],
  });
});

describe("checkBuiltAssets", () => {
  it("passes with the hero images, the favicon and the worker", () => {
    put("hero/mesh-1862.webp");
    put("hero/mesh-930.webp");
    put("favicon.svg");
    put("assets/maplibre-gl-worker-AbC123.js");
    expect(checkBuiltAssets(site)).toEqual([]);
  });
  it("names each missing file and an oversized image", () => {
    put("hero/mesh-1862.webp", 200 * 1024);
    const fails = checkBuiltAssets(site).join("\n");
    expect(fails).toContain("hero/mesh-930.webp: missing");
    expect(fails).toContain("favicon.svg: missing");
    expect(fails).toContain("exceeds 120 KB");
    expect(fails).toContain("maplibre-gl-worker");
  });
});

describe("size budget", () => {
  it("treats the worker as lazy and counts the wide hero image and the display fonts in the first load", () => {
    expect(isLazy("assets/maplibre-gl-worker-AbC123.js")).toBe(true);
    const files = [
      "index.html",
      "hero/mesh-1862.webp",
      "hero/mesh-930.webp",
      "assets/barlow-condensed-latin-500-normal-x.woff2",
      "assets/maplibre-gl-worker-AbC123.js",
    ];
    expect(firstLoadFiles(files)).toEqual([
      "index.html",
      "hero/mesh-1862.webp",
      "assets/barlow-condensed-latin-500-normal-x.woff2",
    ]);
  });
});

describe("public observatory assets", () => {
  it("ships every monitored country with three dated inputs and the same PNG geometry as the live product", () => {
    const raw = (url: URL) => JSON.parse(readFileSync(url, "utf8"));
    const folder = new URL("../public/observatory/", import.meta.url);
    const index = raw(new URL("index.json", folder));
    const zones: string[] = raw(new URL("../../../scripts/live/zones.json", import.meta.url));
    const areas = raw(new URL("../../../scripts/live/satellite-areas.json", import.meta.url));
    expect(index).toMatchObject({
      schemaVersion: 1,
      source: "NASA GIBS / NOAA-20 VIIRS",
      layer: NIGHT_THUMBNAIL.layer,
      method: "pixel-rgb-median",
    });
    expect(Object.keys(index.zones).sort()).toEqual([...zones].sort());
    for (const zone of zones) {
      const area: unknown = areas[zone];
      if (!isSatelliteArea(area)) throw new Error("Missing observation bounds for " + zone);
      const png = readFileSync(new URL(zone + ".png", folder));
      const { dates, sha256 } = index.zones[zone];
      expect(dates).toHaveLength(3);
      expect(new Set(dates).size).toBe(3);
      expect(dates.every((date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date))).toBe(true);
      expect(satelliteDimensions(png)).toEqual(satelliteSize(area, NIGHT_THUMBNAIL.side));
      expect(createHash("sha256").update(png).digest("hex")).toBe(sha256);
    }
  });
});
