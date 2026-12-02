import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { describe, expect, it } from "vitest";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import {
  buildRailSnapshot,
  hatchedText,
  isHatched,
  lastSixHours,
  levelWord,
  orderRail,
  shapeMissing,
  type RailSnapshot,
} from "./order.js";

const LAST = bundle.bins[bundle.bins.length - 1] as number;
const FIRST = bundle.bins[0] as number;
const base = (bundle.results.ES as Record<string, ZoneResult>)[String(LAST)] as ZoneResult;

const snap = (
  zone: string,
  level: "none" | "watch" | "confirmed",
  probability: number,
): RailSnapshot => ({
  zone,
  hatched: false,
  level,
  probability,
  word: levelWord(level),
  trace: { points: [], summary: "" },
});
const hatched = (zone: string): RailSnapshot => ({
  zone,
  hatched: true,
  level: null,
  probability: null,
  word: "No data",
  trace: { points: [], summary: "" },
});

describe("levelWord", () => {
  it("uses Quiet for none", () => {
    expect(levelWord("none")).toBe("Quiet");
    expect(levelWord("watch")).toBe("Watch");
    expect(levelWord("confirmed")).toBe("Confirmed");
  });
});

describe("isHatched and hatchedText", () => {
  it("is hatched for no result, empty used, or a note", () => {
    expect(isHatched(undefined)).toBe(true);
    expect(isHatched({ ...base, witnesses: { ...base.witnesses, used: [] } })).toBe(true);
    expect(isHatched({ ...base, note: "No witnesses here" })).toBe(true);
    expect(isHatched(base)).toBe(false);
  });
  it("words the text from the note", () => {
    expect(hatchedText("No witnesses here")).toBe("No witnesses here");
    expect(hatchedText(null)).toBe("No data");
    expect(hatchedText(undefined)).toBe("No data");
  });
});

describe("orderRail", () => {
  it("orders by level, then descending probability, then code, hatched last by code", () => {
    const input = [
      hatched("ZZ"),
      snap("B", "none", 0.9),
      snap("D", "watch", 0.4),
      hatched("AA"),
      snap("C", "confirmed", 0.5),
      snap("A", "confirmed", 0.5),
      snap("E", "confirmed", 0.9),
    ];
    expect(orderRail(input).map((s) => s.zone)).toEqual(["E", "A", "C", "D", "B", "AA", "ZZ"]);
  });
  it("gives the same order for reversed input", () => {
    const input = [snap("B", "watch", 0.2), snap("A", "watch", 0.2), hatched("C")];
    expect(orderRail([...input].reverse())).toEqual(orderRail(input));
  });
});

describe("buildRailSnapshot", () => {
  const snaps = buildRailSnapshot(bundle, LAST);
  const get = (z: string): RailSnapshot => snaps.find((s) => s.zone === z) as RailSnapshot;

  it("shows a level and probability for a witnessed zone", () => {
    expect(get("ES").hatched).toBe(false);
    expect(get("ES").level).toBe("confirmed");
    expect(get("ES").probability).not.toBeNull();
  });
  it("hatched zones carry no level, probability or Quiet", () => {
    expect(get("ES-CN")).toMatchObject({
      hatched: true,
      level: null,
      probability: null,
      word: "No witnesses here",
    });
    expect(get("ES-IB")).toMatchObject({
      hatched: true,
      level: null,
      probability: null,
      word: "No data",
    });
    for (const s of snaps.filter((x) => x.hatched)) {
      expect(s.word).not.toBe("Quiet");
      expect(s.trace.points).toEqual([]);
    }
  });
  it("puts hatched zones last", () => {
    const ordered = orderRail(snaps);
    const firstHatched = ordered.findIndex((s) => s.hatched);
    expect(ordered.slice(firstHatched).every((s) => s.hatched)).toBe(true);
  });
  it("treats a zone with no result for the bin as No data, with no level carried forward", () => {
    const missing: ReplayBundle = {
      ...bundle,
      results: { ...bundle.results, ES: { [String(FIRST)]: base } },
    };
    const es = buildRailSnapshot(missing, LAST).find((s) => s.zone === "ES") as RailSnapshot;
    expect(es).toMatchObject({ hatched: true, level: null, probability: null, word: "No data" });
  });
});

describe("lastSixHours", () => {
  it("returns only existing real-time bins up to the bin, with a summary", () => {
    const t = lastSixHours(bundle, "ES", LAST);
    expect(t.points.length).toBe(bundle.bins.length);
    expect(t.summary).toMatch(/first .* last .* lowest/);
  });
  it("returns fewer points when history is short", () => {
    const t = lastSixHours(bundle, "ES", bundle.bins[2] as number);
    expect(t.points.length).toBe(3);
  });
  it("is empty for a zone with no results and never reads hindsight", () => {
    const noReal: ReplayBundle = { ...bundle, results: { ...bundle.results, ES: {} } };
    expect(lastSixHours(noReal, "ES", LAST).points).toEqual([]);
  });
  it("drops bins older than six hours", () => {
    const t = lastSixHours(bundle, "ES", LAST + 7 * 3600);
    expect(t.points).toEqual([]);
  });
});

describe("shapeMissing", () => {
  it("flags a zone not in the country file", () => {
    expect(shapeMissing("XZ", ["ES", "PT"])).toBe(true);
    expect(shapeMissing("ES", new Set(["ES"]))).toBe(false);
  });
});
