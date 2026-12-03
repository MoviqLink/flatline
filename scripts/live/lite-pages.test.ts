import { describe, expect, it } from "vitest";
import { findRestricted } from "./no-raw.ts";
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

  it("says 'Since: not applicable.' for a quiet zone and gives the time for a zone with a start", async () => {
    const r = await ran({ zones: ZONES, dark: { ES: { share: 0.9, fromBin: 70 } } });
    expect(r.state.zones["DE"]?.since).toBeNull();
    expect(r.files.get("lite/DE.html")).toContain("Since: not applicable.</p>");
    expect(r.files.get("lite/DE.html")).not.toContain("not applicable UTC");
    const since = r.state.zones["ES"]?.since;
    expect(typeof since).toBe("number");
    expect(r.files.get("lite/ES.html")).toMatch(/Since: [^<]+ UTC\.<\/p>/);
  });

  it("carries a five-minute refresh tag only when the refresh option is on", async () => {
    const on = await ran({ zones: ZONES });
    expect(on.files.get("lite/index.html")).toContain('<meta http-equiv="refresh" content="300">');
    const off = await ran({ zones: ZONES }, { refresh: false });
    expect(off.files.get("lite/index.html")).not.toContain("refresh");
  });

  it("writes the whole Red Eléctrica credit line, so that its date is not cut to a lone year", async () => {
    const r = await ran({ zones: ZONES, ree: "ok" });
    const credit = "Source: Red Eléctrica de España. Last updated 2026-12-03T04:42:05.000+01:00";
    expect(credit).toHaveLength(75);
    expect(r.state.sources["ree"]?.creditLine).toBe(credit);
    expect(r.files.get("lite/DE.html")).toContain(credit);
    const lite = new Map([...r.files].filter(([path]) => path.startsWith("lite/")));
    expect(findRestricted(lite, [2026])).toBeNull();
    expect(r.state.reading.zonesByLevel).toEqual({ none: 3, watch: 0, confirmed: 0 });
  });
});
