import { describe, expect, it } from "vitest";
import { validateReplayBundle } from "@flatline/catalog-types";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";
import { fit } from "./budget.ts";
import { buildBundle } from "./bundle.ts";
import { FORBIDDEN_WORDS, eventName, knownEventIds } from "./names.ts";
import { hiding, nodeFs } from "./node-fs.ts";
import { buildRecorded } from "./recorded.ts";
import { timeZonesFor } from "./reference.ts";
import { makeInput } from "./testkit.ts";

const settings = committedSettings();
const fs = nodeFs();
const counts = attributionCounts(fs, settings.routesIntactThreshold);

describe("recorded events", () => {
  it("names every event with a place and a date and no forbidden word", () => {
    expect(eventName("iberia", 1_745_836_380, "Europe/Madrid")).toBe(
      "Iberian Peninsula, 28 April 2025",
    );
    for (const id of knownEventIds()) expect(eventName(id, 0, "UTC")).not.toMatch(FORBIDDEN_WORDS);
  });

  it("stops with the zone code when a zone has no time zone", () => {
    expect(() => timeZonesFor(["ES", "XX"], { ES: "Europe/Madrid" })).toThrow(/zone XX/);
  });

  it("falls back to a longer bin when a bundle is over budget, and says which", () => {
    const build = (stride: number) =>
      buildBundle(
        makeInput({ bins: 24, probes: 6, darkFrom: 8, dark: 4, sensors: 2 }, { binStride: stride }),
      );
    const one = fit(build);
    if (!one.ok) throw new Error(one.error);
    const r = fit(build, one.value.bytes - 1);
    expect(r.ok && r.value.stride).toBeGreaterThan(1);
    expect(fit(build, 10).ok).toBe(false);
  });

  it("builds every event, valid, twice to the same bytes, about 3 h after the onset", () => {
    const a = buildRecorded(fs, settings, counts);
    const b = buildRecorded(fs, settings, counts);
    expect(a.map((x) => x.fitted.text)).toEqual(b.map((x) => x.fitted.text));
    for (const e of a) {
      expect(validateReplayBundle(JSON.parse(e.fitted.text)).ok).toBe(true);
      expect(e.entry.hoursAfterOnset).toBeGreaterThan(2.9);
      expect(e.entry.hoursAfterOnset).toBeLessThanOrEqual(3);
      expect(e.fitted.bundle.name).not.toMatch(FORBIDDEN_WORDS);
    }
    const iberia = a.find((x) => x.entry.id === "iberia");
    expect(iberia?.fitted.bundle.verifiedAccount.quote).toContain("12:33 CEST");
  });

  it("still builds without the git-ignored fixtures and names them", () => {
    const bare = hiding(fs, ["fixtures/ioda", "fixtures/ripestat"]);
    for (const e of buildRecorded(bare, settings, counts)) {
      expect(e.entry.missingWitnesses).toEqual(expect.arrayContaining(["ioda", "ripestat"]));
      expect(e.fitted.bundle.missingWitnesses).toEqual(e.entry.missingWitnesses);
    }
  });
});
