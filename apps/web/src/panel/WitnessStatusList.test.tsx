// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ZoneResult } from "@flatline/catalog-types";
import { afterEach, describe, expect, it } from "vitest";
import { esCnResult, esResult, ptResult } from "../test-support/test-bundle-zones.js";
import { WitnessStatusList } from "./WitnessStatusList.js";

afterEach(cleanup);
const show = (r: ZoneResult | undefined): HTMLElement => {
  render(<WitnessStatusList result={r} mode="development" />);
  return document.querySelector('[data-panel="witness-status"]') as HTMLElement;
};
const row = (family: string): Element | null => document.querySelector(`[data-family="${family}"]`);
const w = (r: ZoneResult, patch: Partial<ZoneResult["witnesses"]>): ZoneResult => ({
  ...r,
  witnesses: { ...r.witnesses, ...patch },
});

describe("WitnessStatusList", () => {
  it.each([
    ["unreachable", "unreachable"],
    ["noBaseline", "no baseline"],
    ["baselineTooShort", "baseline too short"],
    ["noSpread", "no spread"],
  ] as const)("shows %s as the word '%s'", (key, word) => {
    show(w(esResult(9), { used: [], [key]: ["radio"] }));
    expect(row("radio")?.getAttribute("data-status")).toBe(word);
    expect(row("radio")?.textContent).toContain(word);
  });

  it("shows used, and one status word for a family in two lists", () => {
    show(w(esResult(9), { stale: ["radio"] }));
    expect(row("grid")?.getAttribute("data-status")).toBe("used");
    expect(row("radio")?.getAttribute("data-status")).toBe("stale");
    expect(document.querySelectorAll('[data-family="radio"]')).toHaveLength(1);
  });

  it("draws a stale family with the hatch and as no evidence", () => {
    show(ptResult(9));
    expect(row("citizen-sensors")?.querySelector(".stale-hatch")).not.toBeNull();
    expect(row("citizen-sensors")?.textContent).toContain("no evidence");
    expect(row("radio")?.querySelector(".stale-hatch")).toBeNull();
  });

  it("keeps an unreachable source apart from quiet devices", () => {
    show(w(esResult(9), { unreachable: ["radio"] }));
    expect(row("radio")?.textContent).toContain("the source could not be reached");
    expect(row("radio")?.textContent).toContain("not evidence of an outage");
  });

  it("states the baseline kind and weeks, and the supporting figures as inferred", () => {
    show(esResult(9));
    expect(row("grid")?.textContent).toContain("Baseline: same day, 0 weeks");
    const support = document.querySelector('[data-panel="support"]')?.textContent ?? "";
    expect(support).toContain("independent blocks");
    expect(support).toContain("inferred");
  });

  it("names both families of a disagreement with both figures and no average", () => {
    show(ptResult(9));
    const text = document.querySelector('[data-panel="disagreement"]')?.textContent ?? "";
    expect(text).toContain("citizen-sensors and radio disagree");
    expect(text).toContain("0.20");
    expect(text).toContain("1.00");
    expect(text).not.toContain("0.60");
  });

  it.each([
    ["intact", "Routes: intact"],
    ["not_intact", "Routes: not intact"],
    ["no_data", "Routes: no data"],
  ] as const)("states routes %s", (status, words) => {
    show(w(esResult(9), { routesStatus: status }));
    expect(document.querySelector('[data-panel="routes"]')?.textContent).toBe(words);
  });

  it("says No witnesses here when no family is listed", () => {
    expect(show(esCnResult(9)).textContent).toContain("No witnesses here");
    cleanup();
    expect(show(undefined).textContent).toContain("No witnesses here");
  });
});
