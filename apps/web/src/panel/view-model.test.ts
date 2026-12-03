import type { FamilyId, ZoneResult } from "@flatline/engine";
import { describe, expect, it } from "vitest";
import { esResult, frResult, ptResult } from "../test-support/test-bundle-zones.js";
import {
  attributionView,
  disagreementView,
  kindWording,
  magnitudeWording,
  witnessStatus,
} from "./view-model.js";

type W = ZoneResult["witnesses"];
const F = "radio" as FamilyId;
const empty: W = {
  used: [],
  stale: [],
  unreachable: [],
  noBaseline: [],
  baselineTooShort: [],
  noSpread: [],
  routesStatus: "no_data",
};
const only = (key: keyof W): W => ({ ...empty, [key]: [F] });

describe("witnessStatus", () => {
  it.each([
    ["unreachable", "unreachable"],
    ["stale", "stale"],
    ["noBaseline", "no baseline"],
    ["baselineTooShort", "baseline too short"],
    ["noSpread", "no spread"],
    ["used", "used"],
  ] as const)("%s gives %s", (key, word) => {
    expect(witnessStatus(F, only(key))).toBe(word);
  });
  it("returns null for a family in no list", () => {
    expect(witnessStatus(F, empty)).toBeNull();
  });
  it("follows the precedence when a family is in two lists", () => {
    expect(witnessStatus(F, { ...empty, used: [F], stale: [F] })).toBe("stale");
    expect(witnessStatus(F, { ...empty, stale: [F], unreachable: [F] })).toBe("unreachable");
    expect(witnessStatus(F, { ...empty, noSpread: [F], baselineTooShort: [F] })).toBe(
      "baseline too short",
    );
    expect(witnessStatus(F, { ...empty, noBaseline: [F], stale: [F] })).toBe("stale");
    expect(witnessStatus(F, { ...empty, used: [F], noSpread: [F] })).toBe("no spread");
  });
});

describe("kindWording", () => {
  const es = esResult(9);
  it("gives the engine label verbatim for electrical", () => {
    expect(kindWording(es)).toEqual({ text: es.kindLabel, verbatim: true });
  });
  it("gives the label verbatim for internet disruption", () => {
    const r = {
      ...es,
      kind: "internet_disruption",
      kindLabel: "Internet disruption",
    } as ZoneResult;
    expect(kindWording(r)).toEqual({ text: "Internet disruption", verbatim: true });
  });
  it("gives the engine label verbatim when undetermined, with no substitute", () => {
    expect(kindWording(ptResult(9))).toEqual({
      text: "Disruption, cause undetermined",
      verbatim: true,
    });
  });
  it("is null when the engine gave no label", () => {
    expect(kindWording({ ...es, kindLabel: null })).toBeNull();
  });
  it("is null at level none", () => {
    expect(kindWording(frResult(0))).toBeNull();
  });
});

describe("magnitudeWording", () => {
  const base = { ...esResult(9), magnitude: null } as ZoneResult;
  it("prints the engine reason in words, never as a code", () => {
    const a = magnitudeWording({ ...base, magnitudeMissingReason: "population_missing" });
    const b = magnitudeWording({ ...base, magnitudeMissingReason: "zero_dark_share" });
    expect(a).toBe("Magnitude not available: no population figure for this zone");
    expect(b).toBe("Magnitude not available: no share of the zone is dark");
  });
  it("says only Magnitude not available with no reason", () => {
    expect(magnitudeWording({ ...base, magnitudeMissingReason: null })).toBe(
      "Magnitude not available",
    );
  });
  it("is null when a magnitude exists", () => {
    const shown = {
      ...esResult(9),
      magnitude: esResult(9).pOutage,
      magnitudeMissingReason: "zero_dark_share",
    } as ZoneResult;
    expect(magnitudeWording(shown)).toBeNull();
  });
});

describe("attributionView", () => {
  it("says Not decided yet when decidedAt is null", () => {
    const r = { ...esResult(9), attribution: { ...esResult(9).attribution, decidedAt: null } };
    expect(attributionView(r)).toEqual({ decided: false, decision: "Not decided yet" });
  });
  it("gives the decision bin when decided", () => {
    const r = { ...esResult(9), attribution: { ...esResult(9).attribution, decidedAt: 5 } };
    expect(attributionView(r)).toEqual({ decided: true, decidedAt: 5 });
  });
  it("shows nothing at level none", () => {
    expect(attributionView(frResult(0))).toBeNull();
  });
});

describe("disagreementView", () => {
  it("lists both figures and no average", () => {
    const r = ptResult(9);
    const view = disagreementView(r);
    expect(view).toHaveLength(r.disagreements.length);
    for (const item of view) expect(Object.keys(item).sort()).toEqual(["a", "b", "families"]);
  });
  it("is empty without disagreements", () => {
    expect(disagreementView(frResult(0))).toEqual([]);
  });
});
