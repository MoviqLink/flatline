import { describe, expect, it } from "vitest";
import { ran } from "./run-testkit.ts";

const ZONES = ["DE", "ES", "PT"];
const PAGE_LIMIT = 15_000;

describe("lite pages of a reading built from recorded-looking observations", () => {
  it("are small, parse as plain pages and link every zone", async () => {
    const r = await ran({ zones: ZONES, dark: { ES: { share: 0.9, fromBin: 70 } } });
    const pages = [...r.files].filter(([p]) => p.startsWith("lite/"));
    expect(pages).toHaveLength(ZONES.length + 1);
    for (const [, html] of pages) {
      expect(Buffer.byteLength(html)).toBeLessThan(PAGE_LIMIT);
      expect(html.startsWith("<!doctype html>")).toBe(true);
      expect(html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">');
      expect(html).not.toMatch(/<script|https?:\/\//i);
    }
    const index = r.files.get("lite/index.html") as string;
    expect(index.indexOf("Spain")).toBeLessThan(index.indexOf("Germany"));
    expect(r.files.get("lite/ES.html")).toContain("<strong>Watch.</strong>");
    expect(r.files.get("lite/ES.html")).toContain(r.state.zones["ES"]?.line);
  });

  it("carries a five-minute refresh tag only when the refresh option is on", async () => {
    const on = await ran({ zones: ZONES });
    expect(on.files.get("lite/index.html")).toContain('<meta http-equiv="refresh" content="300">');
    const off = await ran({ zones: ZONES }, { refresh: false });
    expect(off.files.get("lite/index.html")).not.toContain("refresh");
  });
});
