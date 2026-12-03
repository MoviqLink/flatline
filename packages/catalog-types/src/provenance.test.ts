import { describe, expect, it } from "vitest";
import { checkProvenance } from "./provenance.js";
import { fact, kindBundle } from "./provenance-testkit.js";
import { validateCatalogIndex, validateReplayBundle } from "./validate.js";

function path(b: unknown): string | true {
  const r = validateReplayBundle(b);
  return r.ok ? true : r.path;
}

describe("missingWitnesses and hoursAfterOnset", () => {
  it("rejects a missing list, a number in it and an empty string", () => {
    const b = kindBundle("recorded");
    delete b["missingWitnesses"];
    expect(path(b)).toBe("missingWitnesses");
    expect(path({ ...kindBundle("recorded"), missingWitnesses: [3] })).toBe("missingWitnesses[0]");
    expect(path({ ...kindBundle("recorded"), missingWitnesses: ["a", ""] })).toBe(
      "missingWitnesses[1]",
    );
    expect(path({ ...kindBundle("recorded"), missingWitnesses: ["ioda"] })).toBe(true);
  });

  it("rejects an entry with a negative or NaN hoursAfterOnset", () => {
    const entry = {
      id: "e",
      name: "Iberian Peninsula, 28 April 2025",
      kind: "recorded",
      zones: ["ES"],
      zoneTimeZones: { ES: "Europe/Madrid" },
      bundlePath: "e.json",
      assumedOnsetUtc: "2025-04-28T10:33:00Z",
      verifiedOnsetUtc: null,
      timeZone: "Europe/Madrid",
      verdict: "match",
      missingWitnesses: [],
      hoursAfterOnset: 3,
    };
    const by = { script: "s", inputs: [], generatedAt: "x" };
    const at = (e: object) => {
      const r = validateCatalogIndex({ generatedBy: by, events: [e] });
      return r.ok ? true : r.path;
    };
    expect(at(entry)).toBe(true);
    expect(at({ ...entry, hoursAfterOnset: -1 })).toBe("events[0].hoursAfterOnset");
    expect(at({ ...entry, hoursAfterOnset: Number.NaN })).toBe("events[0].hoursAfterOnset");
    expect(at({ ...entry, missingWitnesses: [""] })).toBe("events[0].missingWitnesses[0]");
  });
});

describe("provenance", () => {
  it("accepts matching bundles of both kinds", () => {
    expect(path(kindBundle("recorded"))).toBe(true);
    expect(path(kindBundle("simulation"))).toBe(true);
  });

  it("rejects a simulated Fact in a recorded bundle, with its path", () => {
    const b = kindBundle("recorded");
    b["familyCounts"]["0"].f.silent = fact(["simulation:probes"], "inferred");
    expect(path(b)).toBe("familyCounts.0.f.silent");
  });

  it("rejects a measured Fact or a registry id in a simulation", () => {
    const b = kindBundle("simulation");
    b["familyCounts"]["0"].f.silent = fact(["simulation:probes"], "measured");
    expect(path(b)).toBe("familyCounts.0.f.silent");
    const c = kindBundle("simulation");
    c["results"].ES["0"].witnesses[0].dark = fact(["probes"], "inferred");
    expect(path(c)).toBe("results.ES.0.witnesses[0].dark");
  });

  it("never throws on deep or odd values", () => {
    let deep: unknown = {};
    for (let i = 0; i < 10000; i++) deep = { a: deep };
    expect(checkProvenance(deep, "simulation")).toBeNull();
    for (const v of [null, 3, [], "x"]) expect(checkProvenance(v, "recorded")).toBeNull();
  });
});
