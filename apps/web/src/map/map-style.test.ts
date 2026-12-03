import { describe, expect, it } from "vitest";
import { TOKENS } from "../styles/tokens.js";
import { buildMapStyle } from "./map-style.js";
import { HATCH_SIZE, drawHatchPattern, type CanvasFactory, type HatchImage } from "./hatch.js";

const FAMILIES = ["citizen-sensors", "radio"];
const style = buildMapStyle(
  "countries.geo.json",
  "data:image/png;base64,AAAA",
  FAMILIES,
) as unknown as {
  sprite?: unknown;
  glyphs?: unknown;
  sources: Record<string, { data: unknown }>;
  layers: { id: string; type: string; paint?: Record<string, unknown> }[];
};
const layer = (id: string) => style.layers.find((l) => l.id === id);

describe("buildMapStyle", () => {
  it("has no sprite, no glyphs and no symbol layer", () => {
    expect(style.sprite).toBeUndefined();
    expect(style.glyphs).toBeUndefined();
    expect(style.layers.some((l) => l.type === "symbol")).toBe(false);
  });
  it("has no absolute URL anywhere", () => {
    const text = JSON.stringify(style);
    expect(text).not.toMatch(/https?:\/\//);
    expect(style.sources.countries?.data).toBe("countries.geo.json");
  });
  it("has the night background and the named layers", () => {
    expect(layer("background")?.paint?.["background-color"]).toBe(TOKENS["--night"]);
    for (const id of [
      "countries-fill",
      "countries-stale",
      "countries-outline",
      "countries-outline-confirmed",
      "countries-outline-watch",
    ]) {
      expect(layer(id)).toBeDefined();
    }
    for (const f of FAMILIES) expect(layer(`beacon-${f}`)?.type).toBe("circle");
    expect(style.layers.filter((l) => l.id.startsWith("beacon-"))).toHaveLength(FAMILIES.length);
  });
  it("draws every country as land under the zones", () => {
    const ids = style.layers.map((l) => l.id);
    expect(layer("land")?.paint?.["fill-color"]).toBe(TOKENS["--land"]);
    expect(layer("land-outline")?.paint?.["line-color"]).toBe(TOKENS["--hairline"]);
    expect(ids.indexOf("land")).toBeLessThan(ids.indexOf("countries-fill"));
  });
  it("only the watch outline is dashed, and confirmed is solid in --confirmed", () => {
    expect(layer("countries-outline-watch")?.paint?.["line-dasharray"]).toBeDefined();
    expect(layer("countries-outline-confirmed")?.paint?.["line-dasharray"]).toBeUndefined();
    expect(layer("countries-outline-confirmed")?.paint?.["line-color"]).toBe(TOKENS["--confirmed"]);
    expect(layer("countries-stale")?.paint?.["fill-pattern"]).toBe("stale-hatch");
  });
});

function fakeCanvas(): CanvasFactory {
  return (width, height) => {
    let stored: HatchImage = { width, height, data: new Uint8ClampedArray(width * height * 4) };
    return {
      getContext: () => ({
        createImageData: (w, h) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        }),
        putImageData: (image) => void (stored = image),
        getImageData: () => stored,
      }),
    };
  };
}

describe("drawHatchPattern", () => {
  it("draws diagonal lines in --stale on 8 x 8 px, the same each time", () => {
    const a = drawHatchPattern(fakeCanvas());
    const b = drawHatchPattern(fakeCanvas());
    expect(a.width).toBe(HATCH_SIZE);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(Array.from(a.data.slice(0, 4))).toEqual([0x5b, 0x64, 0x75, 255]);
    expect(Array.from(a.data.slice(4, 8))).toEqual([0, 0, 0, 0]);
    const on = Array.from({ length: 64 }, (_, i) => a.data[i * 4 + 3]).filter((v) => v === 255);
    expect(on).toHaveLength(16);
  });
  it("throws a clear error without a 2D context", () => {
    expect(() => drawHatchPattern(() => ({ getContext: () => null }))).toThrow(/2D canvas/);
  });
});
