// One zone over one window, as the engine's input: the descriptors and, for each of the 96 bins,
// the observations and heartbeat reports. This is the only mapping from adapter output to the
// engine's input types (with `wiring.ts` for the reference statistics). A value the source did
// not publish is not an observation, so it is missing and never zero.
import type { HeartbeatReport, LevelObservation, Observation, ZoneWitness } from "@flatline/engine";
import { atlasSilent, levelBins, routesRatios, BIN_SECONDS, WINDOW_BINS } from "./detector-bins.ts";
import type { TimedValue } from "./detector-bins.ts";
import { descriptorsFor } from "./detector-descriptors.ts";
import type { SourceId } from "./detector-descriptors.ts";
import type { HeartbeatZone, ZoneData } from "./detector-sources.ts";

export interface ZoneWindowInput {
  readonly zone: string;
  readonly start: number;
  readonly sources: readonly SourceId[];
  readonly descriptors: readonly ZoneWitness[];
  readonly observations: readonly (readonly Observation[])[];
  readonly reports: readonly (readonly HeartbeatReport[])[];
  /** An Evidence_Signal of the grid Family, or a frequency series that serves the zone, has a value. */
  readonly gridWitness: boolean;
  readonly probes: number;
}

export interface WindowOptions {
  /** Leave out IODA and RIPEstat (Requirement 26.11, data-truth.md rule 6). */
  readonly withoutIodaRipestat: boolean;
}

const IODA_FAMILY_SIGNALS: readonly (readonly [string, string])[] = [
  ["ioda-active-probing", "ping-slash24"],
  ["ioda-telescope", "merit-nt"],
  ["ioda-search-traffic", "gtr"],
  ["ioda-search-traffic", "gtr-norm"],
];

function levelObservations(
  family: string,
  signal: string,
  zone: string,
  start: number,
  points: readonly TimedValue[],
  into: Observation[][],
): boolean {
  let any = false;
  levelBins(points, start).forEach((value, i) => {
    if (value === null) return;
    any = true;
    const o: LevelObservation = {
      kind: "level",
      family,
      signal,
      zone,
      bin: start + i * BIN_SECONDS,
      value,
    };
    into[i]?.push(o);
  });
  return any;
}

function heartbeatReports(
  family: string,
  source: string,
  zone: string,
  start: number,
  z: HeartbeatZone,
  into: HeartbeatReport[][],
): boolean {
  let any = false;
  for (const r of z.reports) {
    const i = Math.floor((r.t - start) / BIN_SECONDS);
    if (i < 0 || i >= WINDOW_BINS) continue;
    into[i]?.push({ family, zone, deviceId: r.deviceId, source, t: r.t });
    any = true;
  }
  return any;
}

/** The engine input of one zone and window, or null when the zone has no witness at all. */
export function zoneWindow(
  zone: string,
  start: number,
  d: ZoneData,
  options: WindowOptions,
): ZoneWindowInput | null {
  const sources = new Set<SourceId>();
  const obs: Observation[][] = Array.from({ length: WINDOW_BINS }, () => []);
  const reps: HeartbeatReport[][] = Array.from({ length: WINDOW_BINS }, () => []);
  let probes = 0;
  if (d.atlas !== null && d.atlas.probes > 0) {
    sources.add("ripe-atlas");
    const silent = atlasSilent(d.atlas.events, start);
    probes = Math.max(d.atlas.probes, ...silent.map((ids) => ids.length));
    silent.forEach((ids, i) => {
      obs[i]?.push({
        kind: "device",
        family: "ripe-atlas-probes",
        zone,
        bin: start + i * BIN_SECONDS,
        n: probes,
        silentDeviceIds: ids,
      });
    });
  }
  if (d.ioda !== null && !options.withoutIodaRipestat) {
    for (const [family, signal] of IODA_FAMILY_SIGNALS) {
      const points = d.ioda.get(signal);
      if (points !== undefined && levelObservations(family, signal, zone, start, points, obs)) {
        sources.add("ioda");
      }
    }
  }
  const routing = d.routing;
  if (routing !== null && !(options.withoutIodaRipestat && routing.source !== undefined)) {
    sources.add(routing.source === "ripestat" ? "ripestat" : "ioda");
    routesRatios(routing.points, start).forEach((ratio, i) => {
      if (ratio === null) return;
      obs[i]?.push({
        kind: "routes",
        family: "routing",
        zone,
        bin: start + i * BIN_SECONDS,
        ratio,
      });
    });
  }
  if (
    d.sensors !== null &&
    heartbeatReports("citizen-sensors", "sensor-community", zone, start, d.sensors, reps)
  ) {
    sources.add("sensor-community");
  }
  if (d.wspr !== null && heartbeatReports("radio", "wspr", zone, start, d.wspr, reps)) {
    sources.add("wspr");
  }
  let gridWitness = false;
  for (const [signal, points] of d.demand ?? []) {
    if (levelObservations("grid", signal, zone, start, points, obs)) {
      gridWitness = true;
      sources.add(signal === "real" ? "ree" : (d.loadSource ?? "energy-charts"));
    }
  }
  const served = descriptorsFor(["energy-charts"]).find(
    (x) => x.family === "grid-frequency",
  )?.servedZones;
  if (d.frequency !== null && served?.includes(zone) === true) {
    if (levelObservations("grid-frequency", "frequency", zone, start, d.frequency, obs)) {
      gridWitness = true;
      sources.add("energy-charts");
    }
  }
  if (sources.size === 0) return null;
  return {
    zone,
    start,
    sources: [...sources].sort(),
    descriptors: descriptorsFor([...sources]),
    observations: obs,
    reports: reps,
    gridWitness,
    probes,
  };
}
