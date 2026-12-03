// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkBuiltAssets } from "./built-assets.ts";
import { firstLoadFiles, isLazy } from "./sizes.ts";

let site: string;
beforeEach(() => {
  site = mkdtempSync(join(tmpdir(), "flatline-assets-"));
  mkdirSync(join(site, "hero"));
  mkdirSync(join(site, "assets"));
});
afterEach(() => rmSync(site, { recursive: true, force: true }));

const put = (name: string, size = 10): void => writeFileSync(join(site, name), "x".repeat(size));

describe("checkBuiltAssets", () => {
  it("passes with the hero images, the favicon and the worker", () => {
    put("hero/earth-1920.webp");
    put("hero/earth-808.webp");
    put("favicon.svg");
    put("assets/maplibre-gl-worker-AbC123.js");
    expect(checkBuiltAssets(site)).toEqual([]);
  });
  it("names each missing file and an oversized image", () => {
    put("hero/earth-1920.webp", 200 * 1024);
    const fails = checkBuiltAssets(site).join("\n");
    expect(fails).toContain("hero/earth-808.webp: missing");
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
      "hero/earth-1920.webp",
      "hero/earth-808.webp",
      "assets/barlow-condensed-latin-500-normal-x.woff2",
      "assets/maplibre-gl-worker-AbC123.js",
    ];
    expect(firstLoadFiles(files)).toEqual([
      "index.html",
      "hero/earth-1920.webp",
      "assets/barlow-condensed-latin-500-normal-x.woff2",
    ]);
  });
});
