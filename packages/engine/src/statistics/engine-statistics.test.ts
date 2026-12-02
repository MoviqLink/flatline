import { describe, expect, it } from "vitest";
import { engineStatisticsFor, lookupStatistic } from "./engine-statistics.js";
import type { EngineStatisticsTable } from "./engine-statistics.js";

const table: EngineStatisticsTable = {
  iberia: {
    "ES.peakShare": { kind: "number", value: 0.724 },
    "PT.peakShare": { kind: "number", value: 0.5 },
    "ES.peakDisconnected20min": { kind: "count", value: 143 },
    "ES.peakWindowStartUtc": { kind: "windowStart", value: "2025-04-28T10:35:00Z" },
    "ES-CN.sensorCommunity.devices": { kind: "count", value: 7 },
    "earlierWeeks.week1.zones": { kind: "count", value: 90 },
  },
};

describe("lookupStatistic", () => {
  it("returns the value of an exact name, qualified or zone-less", () => {
    expect(lookupStatistic(table, "iberia", "ES.peakShare")).toEqual({
      kind: "number",
      value: 0.724,
    });
    expect(lookupStatistic(table, "iberia", "earlierWeeks.week1.zones")?.kind).toBe("count");
  });

  it("resolves an unqualified name when exactly one zone carries it", () => {
    expect(lookupStatistic(table, "iberia", "peakDisconnected20min")?.value).toBe(143);
    expect(lookupStatistic(table, "iberia", "sensorCommunity.devices")?.value).toBe(7);
  });

  it("states an absence for an ambiguous name, an unknown name and an unknown event", () => {
    expect(lookupStatistic(table, "iberia", "peakShare")).toBeUndefined();
    expect(lookupStatistic(table, "iberia", "nonsense")).toBeUndefined();
    expect(lookupStatistic(table, "atlantis", "ES.peakShare")).toBeUndefined();
    expect(lookupStatistic(table, "constructor", "ES.peakShare")).toBeUndefined();
    expect(lookupStatistic(table, "iberia", "toString")).toBeUndefined();
  });

  it("does not match a name that only ends with the same letters", () => {
    expect(lookupStatistic(table, "iberia", "Share")).toBeUndefined();
  });
});

describe("engineStatisticsFor", () => {
  it("answers from the generated table and is absent for an unknown Event", () => {
    expect(engineStatisticsFor("iberia", "ES.peakShare")).toEqual({
      kind: "number",
      value: expect.any(Number),
    });
    expect(engineStatisticsFor("atlantis", "ES.peakShare")).toBeUndefined();
    expect(engineStatisticsFor("iberia", "nonsense")).toBeUndefined();
  });

  it("gives the kinds of the reference file: count, number and window start", () => {
    expect(engineStatisticsFor("iberia", "ES.peakDisconnected20min")?.kind).toBe("count");
    expect(engineStatisticsFor("iberia", "ES.peakWindowStartUtc")?.kind).toBe("windowStart");
    expect(engineStatisticsFor("iberia", "ES.observatoryMinOverNormal.bgp")?.kind).toBe("number");
  });
});
