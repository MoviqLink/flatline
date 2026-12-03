// The one simulated bundle: the scenario file through the seeded generator, then the same
// buildBundle and the same engine settings as the recorded events. No result is typed. Where the
// engine does not reach the level a reader would expect, the build says so and keeps the result.
import { parseProbeArchive } from "@flatline/adapters";
import type { ReplayBundle } from "@flatline/catalog-types";
import type { AttributionCounts, DetectorSettings } from "@flatline/engine";
import type { FixtureFs } from "../validate/fixture-discovery.ts";
import { fit } from "./budget.ts";
import { buildBundle } from "./bundle.ts";
import { entryOf, hoursAfterOnset } from "./index-file.ts";
import { SIMULATION_CREDIT } from "./mark.ts";
import type { BuiltEvent } from "./recorded.ts";
import type { Scenario } from "./scenario-types.ts";
import { firstDark } from "./simulate-devices.ts";
import { simulate } from "./simulate.ts";

export const SCENARIO_PATH = "scripts/build-catalog/scenario/scenario.json";

/** Probe counts per zone from the archive the scenario names, where the file exists. */
export function fixtureProbeCounts(fs: FixtureFs, s: Scenario): Record<string, number> {
  if (!fs.exists(s.probeCountsFrom)) return {};
  const a = parseProbeArchive(fs.readJson(s.probeCountsFrom));
  return a.ok ? Object.fromEntries(a.witness.populations.map((p) => [p.zone, p.count])) : {};
}

const iso = (t: number): string => new Date(t * 1000).toISOString().replace(".000Z", "Z");

/** Expected by a reader against reached by the engine, one line per zone that differs. */
export function expectationLines(s: Scenario, b: ReplayBundle): string[] {
  const out: string[] = [];
  for (const z of s.zones) {
    const rs = Object.values(b.results[z.zone] ?? {});
    const reached = rs.some((r) => r.level === "confirmed")
      ? "confirmed"
      : rs.some((r) => r.level === "watch")
        ? "watch"
        : "none";
    // The kind the engine gives at the bin of the highest fused dark share of the zone.
    const peak = rs.reduce((a, r) => (r.fusedDarkShare.value > a.fusedDarkShare.value ? r : a));
    const kind = peak.kind ?? "none";
    const want = z.internetOnly ? "internet_disruption" : "electrical";
    if (reached !== "confirmed" || kind !== want) {
      out.push(
        `simulation ${z.zone}: a reader expects confirmed ${want}; the engine reached ${reached}, kind ${kind}`,
      );
    }
  }
  return out;
}

export function buildSimulation(
  fs: FixtureFs,
  settings: DetectorSettings,
  counts: AttributionCounts,
): BuiltEvent & { readonly notes: readonly string[] } {
  const s = fs.readJson(SCENARIO_PATH) as Scenario;
  const sim = simulate(s, fixtureProbeCounts(fs, s));
  if (!sim.ok) throw new Error(sim.error);
  const onset = firstDark(s);
  const fitted = fit((stride) =>
    buildBundle({
      id: s.id,
      kind: "simulation",
      name: s.name,
      timeZone: s.timeZone,
      zoneTimeZones: Object.fromEntries(s.zones.map((z) => [z.zone, z.timeZone])),
      start: sim.value.start,
      binCount: sim.value.binCount,
      binStride: stride,
      zones: sim.value.zones,
      devices: sim.value.devices,
      settings,
      counts,
      creditLines: [SIMULATION_CREDIT],
      account: {
        verdict: "no-precise-source",
        sourceGrade: null,
        sourceUrl: null,
        quote: null,
        localTime: null,
        verifiedOnsetUtc: null,
        assumedOnsetUtc: iso(onset),
      },
      missingWitnesses: [],
      ownerUrls: {},
    }),
  );
  if (!fitted.ok) throw new Error(`${s.id}: ${fitted.error}`);
  const bundle = fitted.value.bundle;
  const zones = s.zones.map((z) => z.zone);
  return {
    fitted: fitted.value,
    entry: entryOf(bundle, zones, hoursAfterOnset(bundle, onset, sim.value.binCount)),
    absentFiles: fs.exists(s.probeCountsFrom) ? [] : [s.probeCountsFrom],
    notes: expectationLines(s, bundle),
  };
}
