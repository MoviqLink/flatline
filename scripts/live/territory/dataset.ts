import { mergeProbeObservation } from "./probe-observation.ts";
import { sources, type Entry, type Location, type Observation } from "./model.ts";
const HISTORY_AT_MOST = 96;
type Node = Omit<Location, "countryCode"> & {
  firstObservedAt: number;
  lastObservedAt: number;
  cadenceSeconds: number | null;
  status: "reporting" | "quiet" | "unknown";
  statusObservedAt?: number;
  observations: Observation[];
};
function group(entries: readonly Entry[], cutoffAt: number, collapseHours = false): Entry[][] {
  const nodes = new Map<string, Map<string, Entry>>();
  for (const entry of entries) {
    const { countryCode, sourceId, id, observation } = entry;
    if (observation.observedAt > cutoffAt) continue;
    const key = `${countryCode}:${sourceId}:${id}`;
    const readings = nodes.get(key) ?? new Map<string, Entry>();
    const bucket = collapseHours
      ? (observation.windowStartAt ?? observation.observedAt)
      : observation.observedAt;
    const sample = `${observation.timePrecision ?? "second"}:${bucket}`;
    const previous = readings.get(sample)?.observation;
    if (previous !== undefined && previous.observedAt > observation.observedAt) continue;
    const sameSample = previous?.observedAt === observation.observedAt ? previous : undefined;
    const capturedAt = Math.max(sameSample?.capturedAt ?? 0, observation.capturedAt ?? 0);
    const merged = {
      ...sameSample,
      ...observation,
      ...(capturedAt === 0 ? {} : { capturedAt }),
      metrics: { ...sameSample?.metrics, ...observation.metrics },
    };
    readings.set(sample, {
      ...entry,
      observation:
        sameSample && entry.family === "ripe-atlas-probe"
          ? mergeProbeObservation(sameSample, observation, merged)
          : merged,
    });
    nodes.set(key, readings);
  }
  return [...nodes]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, readings]) =>
      [...readings.values()].sort((a, b) => a.observation.observedAt - b.observation.observedAt),
    );
}

export function mergeHistory(entries: readonly Entry[]): Entry[] {
  return group(entries, Number.POSITIVE_INFINITY).flat();
}

function regularCadence(observations: readonly Observation[]): number | null {
  const last = observations.slice(-8);
  if (last.length < 4) return null;
  const gaps = last.slice(1).map((obs, index) => obs.observedAt - (last[index]?.observedAt ?? 0));
  const sorted = gaps.sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return median !== undefined &&
    median > 0 &&
    sorted.every((gap) => gap >= median * 0.8 && gap <= median * 1.2)
    ? median
    : null;
}

function assembleNode(history: readonly Entry[], last: Entry, cutoffAt: number): Node {
  const {
    id,
    label,
    family,
    sourceId,
    latitude,
    longitude,
    locationPrecision,
    precisionKm,
    coordinateStepDegrees,
  } = last;
  const observations = history.map((entry) => entry.observation);
  const firstObservedAt = observations[0]?.observedAt ?? 0;
  const lastObservedAt = observations.at(-1)?.observedAt ?? 0;
  const explicit = [...observations].reverse().find(({ status }) => status !== undefined);
  const status = explicit?.observedAt === cutoffAt ? (explicit.status ?? "unknown") : "unknown";
  return {
    id,
    ...(label === undefined ? {} : { label }),
    family,
    sourceId,
    latitude,
    longitude,
    locationPrecision,
    precisionKm,
    ...(coordinateStepDegrees === undefined ? {} : { coordinateStepDegrees }),
    firstObservedAt,
    lastObservedAt,
    cadenceSeconds:
      family === "metar" ||
      (family === "sensor-community" && locationPrecision === "published-sensor")
        ? regularCadence(observations)
        : null,
    status,
    ...(explicit === undefined ? {} : { statusObservedAt: explicit.observedAt }),
    observations: observations.slice(-HISTORY_AT_MOST),
  };
}

export function makeTerritory(
  entries: readonly Entry[],
  countries: readonly string[],
  cutoffAt: number,
) {
  const byCountry = new Map(countries.map((country) => [country, [] as Node[]]));
  for (const history of group(entries, cutoffAt, true)) {
    const last = history.at(-1);
    if (last !== undefined)
      byCountry.get(last.countryCode)?.push(assembleNode(history, last, cutoffAt));
  }
  const details = [...byCountry].map(([countryCode, nodes]) => {
    const sourceIds = [...new Set(nodes.map(({ sourceId }) => sourceId))].sort();
    return {
      schemaVersion: 1 as const,
      cutoffAt,
      countryCode,
      nodes,
      sources: sourceIds.map((id) => sources[id]),
    };
  });
  const countrySummaries = details.map(({ countryCode, nodes, sources: available }) => ({
    countryCode,
    nodeCount: nodes.length,
    stationCount: nodes.filter((node) => node.locationPrecision === "published-station").length,
    probeCount: nodes.filter((node) => node.locationPrecision === "published-probe").length,
    sensorCount: nodes.filter((node) => node.locationPrecision === "published-sensor").length,
    cellCount: nodes.filter((node) => node.locationPrecision === "approximate-cell").length,
    sources: available.map(({ id }) => {
      const relevant = nodes.filter(({ sourceId }) => sourceId === id);
      return {
        id,
        nodeCount: relevant.length,
        cellCount: relevant.filter((node) => node.locationPrecision === "approximate-cell").length,
        firstObservedAt: Math.min(...relevant.map((node) => node.firstObservedAt)),
        lastObservedAt: Math.max(...relevant.map((node) => node.lastObservedAt)),
      };
    }),
  }));
  return {
    index: { schemaVersion: 1 as const, cutoffAt, countries: countrySummaries },
    details,
  };
}
