import { describe, expect, it } from "vitest";
import { comparePower, type PowerSeries } from "./power-comparison.ts";

const t = 1796400000;
const feed: PowerSeries = {
  country: "ES",
  id: "operator",
  label: "Operator",
  url: "https://example.test/",
  intervalSeconds: 300,
  demand: [],
  generation: [
    [t - 900, 101],
    [t - 600, 99],
    [t - 300, 100],
    [t, 76],
    [t + 300, 75],
  ],
};
const now = t + 600;

describe("national electrical corroboration", () => {
  it("uses a sustained generation fall at the onset and keeps source and baseline", () => {
    expect(comparePower([feed], t - 60, now).evidence).toMatchObject({
      observedAt: t,
      megawatts: 76,
      referenceMW: 100,
      sourceId: "operator",
      signal: "generation",
    });
    expect(comparePower([feed], null, now).evidence).toBeNull();
    expect(comparePower([feed], t + 1200, t + 1800).evidence).toBeNull();
  });

  it("does not mistake an incomplete interval, missing sample or fresh steady data for a drop", () => {
    expect(comparePower([feed], t, t + 599).evidence).toBeNull();
    const [a, b, , d, e] = feed.generation;
    expect(comparePower([{ ...feed, generation: [a!, b!, d!, e!] }], t, now).evidence).toBeNull();
    const steady: PowerSeries = { ...feed, generation: feed.generation.map(([at]) => [at, 100]) };
    expect(comparePower([steady], t, now)).toMatchObject({ fresh: true, evidence: null });
    expect(comparePower([steady], t + 50 * 60, t + 60 * 60)).toMatchObject({
      fresh: false,
      evidence: null,
    });
  });

  it("can corroborate with the measured demand when generation is missing", () => {
    expect(
      comparePower([{ ...feed, demand: feed.generation, generation: [] }], t, now),
    ).toMatchObject({
      generation: null,
      evidence: { signal: "demand" },
    });
  });
});

describe("publication of live electrical verdicts", () => {
  it("publishes possible incidence when the probes drop without electrical corroboration", async () => {
    const { ran } = await import("./run-testkit.ts");
    const result = await ran({ zones: ["ES"], dark: { ES: { share: 0.8, fromBin: 80 } } });
    expect(result.state.zones["ES"]).toMatchObject({
      level: "watch",
      kind: null,
      powerCheck: { evidence: null },
    });
    expect(result.files.get("lite/ES.html")).toContain("Possible incident. Cause unconfirmed.");
  });

  it("confirms a reported power fall after a probe loss through the full snapshot", async () => {
    const { ran } = await import("./run-testkit.ts");
    const result = await ran({
      zones: ["ES"],
      grid: ["ES"],
      dark: { ES: { share: 0.8, fromBin: 80 } },
    });
    expect(result.state.zones["ES"]).toMatchObject({
      level: "confirmed",
      kind: { value: "electrical" },
      powerCheck: { evidence: { sourceId: "energy-charts", signal: "demand" } },
    });
    expect(result.files.get("lite/ES.html")).toContain("Power outage confirmed.");
  });
});
