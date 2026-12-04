import type { PowerCheck, PowerMeasurement, PowerSignal } from "@flatline/catalog-types";
import type { BuildInput } from "../build-catalog/types.ts";
import { BIN_SECONDS } from "./fetch-window.ts";
import { ENERGY_HISTORY_SECONDS as CUTOFF } from "./electricity-window.ts";

export type Point = readonly [at: number, megawatts: number];
/** Interval starts in UTC. Demand and production belong to the same declared territory. */
export interface PowerSeries {
  readonly country: string;
  readonly id: string;
  readonly label: string;
  readonly url: string;
  readonly intervalSeconds: number;
  readonly demand: readonly Point[];
  readonly generation: readonly Point[];
}

const DROP_RATIO = 0.8;
const FRESH_SECONDS = 45 * 60;
const CADENCES = [300, 900, 1800, 3600];
export function recentProbeDrop(zone: BuildInput["zones"][number], start: number): number | null {
  const at = (index: number) =>
    zone.observations[index]?.find((o) => o.kind === "device" && o.family === "ripe-atlas-probes");
  const last = zone.observations.length - 1;
  const latest = at(last);
  if (latest?.kind !== "device") return null;
  const stillSilent = new Set(latest.silentDeviceIds);
  const maxBins = (3 * 3600) / BIN_SECONDS;
  for (let i = last; i >= Math.max(1, last - maxBins); i--) {
    const before = at(i - 1);
    const after = at(i);
    if (before?.kind !== "device" || after?.kind !== "device" || before.n !== after.n) continue;
    const old = new Set(before.silentDeviceIds);
    const added = new Set(after.silentDeviceIds.filter((id) => !old.has(id) && stillSilent.has(id)))
      .size;
    const stillReporting = before.n - old.size;
    if (added >= 3 && added >= stillReporting * 0.2) return start + i * BIN_SECONDS;
  }
  return null;
}

function readPoints(series: PowerSeries, signal: PowerSignal, now: number): Point[] {
  const unique = new Map(
    series[signal].filter(
      ([at, mw]) =>
        Number.isSafeInteger(at) &&
        at >= now - CUTOFF &&
        at + series.intervalSeconds <= now &&
        Number.isFinite(mw) &&
        mw >= 0,
    ),
  );
  return [...unique].sort((a, b) => a[0] - b[0]);
}

function corroborate(
  points: readonly Point[],
  since: number,
  step: number,
): { point: Point; referenceMW: number } | null {
  const byTime = new Map(points);
  for (const point of points) {
    const [at, mw] = point;
    // Allow rounding to the source interval. A fall already in progress before the
    // incident, or a gap preceding the low values, provides no evidence for it.
    if (at < since || at > since + step) continue;
    const [immediate, b, c] = [1, 2, 3].map((n) => byTime.get(at - n * step));
    const next = byTime.get(at + step);
    if (immediate === undefined || b === undefined || c === undefined || next === undefined)
      continue;
    const referenceMW = [immediate, b, c].sort((x, y) => x - y)[1] as number;
    if (referenceMW <= 0 || Math.min(immediate, b, c) < referenceMW * 0.9) continue;
    if (Math.max(mw, next) <= referenceMW * DROP_RATIO) return { point, referenceMW };
  }
  return null;
}

export function comparePower(
  series: readonly PowerSeries[],
  since: number | null,
  now: number,
): PowerCheck {
  const observations: PowerMeasurement[] = [];
  const evidence: PowerMeasurement[] = [];
  for (const feed of series) {
    if (!CADENCES.includes(feed.intervalSeconds)) continue;
    for (const signal of ["demand", "generation"] as const) {
      const points = readPoints(feed, signal, now);
      const last = points.at(-1);
      if (!last) continue;
      const measurement = (
        [observedAt, megawatts]: Point,
        referenceMW: number | null,
      ): PowerMeasurement => ({
        signal,
        sourceId: feed.id,
        label: feed.label,
        url: feed.url,
        observedAt,
        megawatts,
        referenceMW,
        intervalSeconds: feed.intervalSeconds,
        scope: "country",
      });
      observations.push(measurement(last, null));
      if (since !== null) {
        const match = corroborate(points, since, feed.intervalSeconds);
        if (match) evidence.push(measurement(match.point, match.referenceMW));
      }
    }
  }
  observations.sort((a, b) => b.observedAt - a.observedAt);
  return {
    demand: observations.find((m) => m.signal === "demand") ?? null,
    generation: observations.find((m) => m.signal === "generation") ?? null,
    fresh: observations.some((m) => now - m.observedAt - m.intervalSeconds <= FRESH_SECONDS),
    evidence:
      evidence.sort(
        (a, b) => a.intervalSeconds - b.intervalSeconds || b.observedAt - a.observedAt,
      )[0] ?? null,
  };
}
