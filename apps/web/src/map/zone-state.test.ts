import { describe, expect, it } from "vitest";
import type { ZoneResult } from "@flatline/catalog-types";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { MIN_VISIBLE_WIDTH_KM } from "../settings.js";
import {
  MAX_ZOOM,
  applyZoneStates,
  projectionFor,
  visibleWidthKm,
  zoneVisualState,
  type ZoneVisualState,
} from "./zone-state.js";

const all: ZoneResult[] = Object.values(iberiaTestBundle.results).flatMap((byBin) =>
  Object.values(byBin),
);
const usable = all.filter((r) => r.witnesses.used.length > 0 && r.note === null);
const withLevel = (level: ZoneResult["level"]): ZoneResult => {
  const r = usable.find((x) => x.level === level);
  if (r === undefined) throw new Error(`test bundle has no usable ${level} result`);
  return r;
};

describe("zoneVisualState", () => {
  it("none and watch are lit with a floor of 0.15", () => {
    for (const level of ["none", "watch"] as const) {
      const s = zoneVisualState(withLevel(level));
      expect(s.hatched).toBe(false);
      expect(s.level).toBe(level);
      expect(s.litOpacity).toBeGreaterThanOrEqual(0.15);
      expect(s.litOpacity).toBeLessThanOrEqual(1);
    }
  });
  it("confirmed has no fill", () => {
    const s = zoneVisualState(withLevel("confirmed"));
    expect(s).toEqual({ hatched: false, level: "confirmed", litOpacity: null });
  });
  it("a zone with no result is hatched and carries no level", () => {
    expect(zoneVisualState(undefined)).toEqual({ hatched: true, level: null, litOpacity: null });
  });
  it("a note or an empty used list hatches the zone and drops its level", () => {
    const base = withLevel("watch");
    const noted = zoneVisualState({ ...base, note: "No witnesses here" });
    const empty = zoneVisualState({ ...base, witnesses: { ...base.witnesses, used: [] } });
    for (const s of [noted, empty])
      expect(s).toEqual({ hatched: true, level: null, litOpacity: null });
  });
});

describe("applyZoneStates", () => {
  it("only calls setFeatureState, once per covered zone", () => {
    const calls: unknown[][] = [];
    const states: Record<string, ZoneVisualState> = {
      ES: { hatched: false, level: "watch", litOpacity: 0.5 },
      PT: { hatched: true, level: null, litOpacity: null },
    };
    applyZoneStates({ setFeatureState: (...a) => void calls.push(a) }, states);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.[0]).toEqual({ source: "countries", id: "ES" });
    expect(calls[1]?.[1]).toMatchObject({ covered: true, hatched: true, level: "" });
  });
});

describe("projection and zoom", () => {
  it("is flat at 899 px and a globe at 900 px", () => {
    expect(projectionFor(899)).toBe("mercator");
    expect(projectionFor(900)).toBe("globe");
  });
  it("is flat on any width when the zones span more than one face of a globe", () => {
    expect(projectionFor(1200, 150)).toBe("globe");
    expect(projectionFor(1200, 151)).toBe("mercator");
    expect(projectionFor(1920, 271)).toBe("mercator");
  });
  it("MAX_ZOOM keeps at least 3000 km visible on 1440 px, and 0.1 more would not", () => {
    expect(MIN_VISIBLE_WIDTH_KM).toBe(3000);
    expect(MAX_ZOOM).toBe(5.2);
    expect(visibleWidthKm(1440, MAX_ZOOM)).toBeGreaterThanOrEqual(3000);
    expect(visibleWidthKm(1440, MAX_ZOOM + 0.1)).toBeLessThan(3000);
  });
});
