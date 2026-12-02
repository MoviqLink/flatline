import type { FrequencyStatistic, GridStatistic } from "./grid.js";
import type { HeartbeatStatistic } from "./heartbeat.js";

/**
 * Turns the typed results of the heartbeat and grid statistics into the flat names and kinds
 * that the outage lab uses for `reference/iberia-witnesses.json` (see `loadEntries` in
 * `mcp/outage-lab/src/compare-tool.ts`). A statistic that exists per zone is named
 * `<zone>.<path>`, for example `ES.sensorCommunity.silentShare` or
 * `ES.energyCharts.series.Load.minAfter`.
 *
 * The lab's two kinds are used as it uses them: `count` for the integer leaves `devices`,
 * `reportingBefore`, `reportingAfter` and `missingAfter`, which must match exactly, and
 * `number` for every other figure. A figure the statistic could not compute stays in the list
 * with the value `null`, so a null target can be compared with a null result. Nothing is
 * rescaled or relabelled, and no figure is rounded here beyond what the statistic itself did.
 */

export type FlatKind = "count" | "number";

export interface FlatStatistic {
  /** Zone-qualified name, as the lab shows it. */
  readonly name: string;
  readonly kind: FlatKind;
  readonly value: number | null;
}

const COUNT_LEAVES: ReadonlySet<string> = new Set([
  "devices",
  "reportingBefore",
  "reportingAfter",
  "missingAfter",
]);

function leaf(path: string, name: string, value: number | null): FlatStatistic {
  return { name, kind: COUNT_LEAVES.has(path) ? "count" : "number", value };
}

function fields(prefix: string, record: Readonly<Record<string, number | null>>): FlatStatistic[] {
  return Object.entries(record).map(([key, value]) => leaf(key, `${prefix}.${key}`, value));
}

/** `witness` is `sensorCommunity` or `wspr`; `zones` maps a zone code to its statistic. */
export function flattenHeartbeat(
  witness: "sensorCommunity" | "wspr",
  zones: ReadonlyMap<string, HeartbeatStatistic>,
): FlatStatistic[] {
  return [...zones].flatMap(([zone, s]) =>
    fields(`${zone}.${witness}`, {
      devices: s.devices,
      reportingBefore: s.reportingBefore,
      reportingAfter: s.reportingAfter,
      silentShare: s.silentShare,
      medianLastReportOffsetSeconds: s.medianLastReportOffsetSeconds,
    }),
  );
}

function gridFields(s: GridStatistic): Record<string, number | null> {
  return {
    medianBefore: s.medianBefore,
    minAfter: s.minAfter,
    minOverNormal: s.minOverNormal,
    missingAfter: s.missingAfter,
  };
}

/** energy-charts of one zone: the series by name, and the frequency of its synchronous area. */
export function flattenEnergyCharts(
  zone: string,
  series: ReadonlyMap<string, GridStatistic>,
  frequency: FrequencyStatistic | null,
): FlatStatistic[] {
  const out = [...series].flatMap(([name, s]) =>
    fields(`${zone}.energyCharts.series.${name}`, gridFields(s)),
  );
  out.push(
    ...fields(`${zone}.energyCharts.frequency`, {
      minHz: frequency?.minHz ?? null,
      minAtUtc: frequency?.minAtUtc ?? null,
      secondsFromOnset: frequency?.secondsFromOnset ?? null,
      medianHz: frequency?.medianHz ?? null,
    }),
  );
  return out;
}

/** Red Eléctrica `real` demand, named `realDemand` as the reference names it. Passed through as is. */
export function flattenRedElectrica(zone: string, realDemand: GridStatistic): FlatStatistic[] {
  return fields(`${zone}.redElectrica.realDemand`, gridFields(realDemand));
}
