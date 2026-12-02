// The 13 Events of `reference/expected.json` (Requirement 10.1) and its `control` block (Requirement 7).
import type { ComparisonResult } from "./compare.ts";
import type { EventFixtures, FixtureFs } from "./fixture-discovery.ts";
import { arr, firstBlocked, num, obj, resultOf, str } from "./gate-support.ts";
import type { Json } from "./gate-support.ts";
import { epoch, controlFigures, loadIodaRatios, loadRouting, probeFigures } from "./wiring.ts";
import type { Loaded, ProbeZones } from "./wiring.ts";
import { WEEKS } from "./fixture-discovery.ts";

const SECONDS_PER_WEEK = 7 * 86400;

const PROBE_FIELDS = [
  "probesConnected",
  "peakDisconnected20min",
  "peakShare",
  "operatorsInPeak",
  "baselineMedian20min",
  "peakWindowStartUtc",
] as const;

/** Expected ratios of a datasource map, keys that are `null` or absent read as "no value". */
function ratioKeys(expected: Json, computed: Readonly<Record<string, number>> | null): string[] {
  const keys = new Set(Object.keys(expected));
  for (const k of Object.keys(computed ?? {})) keys.add(k);
  return [...keys].sort();
}

function ratioResults(
  prefix: string,
  expected: Json,
  loaded: Loaded<Readonly<Record<string, number>>>,
): ComparisonResult[] {
  const computed = loaded.kind === "ok" ? loaded.value : null;
  return ratioKeys(expected, computed).map((ds) =>
    resultOf(`${prefix}.${ds}`, expected[ds] ?? null, loaded, (v) => v[ds] ?? null),
  );
}

/** Every comparison of one affected zone of one Event. */
function zoneResults(
  base: string,
  zone: Json,
  fx: EventFixtures,
  cc: string,
  onset: number,
  probes: Loaded<ProbeZones>,
  fs: FixtureFs,
): ComparisonResult[] {
  const out: ComparisonResult[] = [];
  for (const field of PROBE_FIELDS) {
    out.push(
      resultOf(
        `${base}.${field}`,
        zone[field] ?? null,
        probes,
        (z) => probeFigures(z, cc, onset)[field],
      ),
    );
  }
  const ioda = fx.ioda.find((i) => i.country === cc);
  if (ioda !== undefined) {
    const window = loadIodaRatios(fs, ioda.window, cc, onset);
    out.push(
      ...ratioResults(
        `${base}.observatoryMinOverNormal`,
        obj(zone["observatoryMinOverNormal"]),
        window,
      ),
    );
    for (const week of WEEKS) {
      const file = ioda.earlier.find((e) => e.week === week)?.file;
      if (file === undefined) continue;
      const loaded = loadIodaRatios(fs, file, cc, onset - week * SECONDS_PER_WEEK);
      const expectedWeek = obj(obj(zone["observatoryNormalWeeks"])[`minus${week}w`]);
      out.push(
        ...ratioResults(`${base}.observatoryNormalWeeks.minus${week}w`, expectedWeek, loaded),
      );
    }
  }
  const stat = fx.ripestat.find((r) => r.country === cc);
  if (stat !== undefined) {
    const loaded = loadRouting(fs, stat.file, cc, onset);
    const expected = obj(zone["routingMinOverNormal"]);
    for (const key of ["v4Prefixes", "originNetworks"] as const) {
      out.push(
        resultOf(
          `${base}.routingMinOverNormal.${key}`,
          expected[key] ?? null,
          loaded,
          (r) => r[key],
        ),
      );
    }
  }
  return out;
}

export interface EventGate {
  readonly event: string;
  readonly comparisons: ComparisonResult[];
}

/** One entry per Event of `expected.json`. `probes` is the Event-window probe archive, loaded once. */
export function eventComparisons(
  expectedEvents: readonly unknown[],
  fixtures: ReadonlyMap<string, EventFixtures>,
  probes: ReadonlyMap<string, Loaded<ProbeZones>>,
  fs: FixtureFs,
): EventGate[] {
  const gates: EventGate[] = [];
  for (const raw of expectedEvents) {
    const e = obj(raw);
    const id = str(e["id"]);
    const fx = fixtures.get(id);
    const loaded = probes.get(id);
    if (fx === undefined || loaded === undefined) continue;
    const onset = epoch(str(e["assumedOnsetUtc"]));
    const comparisons: ComparisonResult[] = [];
    for (const z of arr(e["zones"])) {
      const zone = obj(z);
      const cc = str(zone["country"]);
      comparisons.push(...zoneResults(`events.${id}.${cc}`, zone, fx, cc, onset, loaded, fs));
    }
    gates.push({ event: id, comparisons });
  }
  return gates;
}

const QUANTILES = ["p50", "p90", "p99", "max"] as const;

/** `expected.json` `control`: windows, zone-hours, quantiles of the peak share, the settings table. */
export function controlComparisons(
  control: Json,
  expectedEvents: readonly unknown[],
  fixtures: ReadonlyMap<string, EventFixtures>,
  probes: ReadonlyMap<string, Loaded<ProbeZones>>,
): ComparisonResult[] {
  const inputs: {
    event: string;
    onset: number;
    countries: readonly string[];
    zones: ProbeZones;
  }[] = [];
  const loaded: Loaded<ProbeZones>[] = [];
  for (const raw of expectedEvents) {
    const e = obj(raw);
    const id = str(e["id"]);
    const p = probes.get(id);
    const fx = fixtures.get(id);
    if (p === undefined || fx === undefined) continue;
    loaded.push(p);
    if (p.kind === "ok") {
      inputs.push({
        event: id,
        onset: epoch(str(e["assumedOnsetUtc"])),
        countries: fx.countries,
        zones: p.value,
      });
    }
  }
  const blocked = firstBlocked(loaded);
  const all: Loaded<ReturnType<typeof controlFigures>> =
    blocked !== null ? blocked : { kind: "ok", value: controlFigures(inputs) };
  const out: ComparisonResult[] = [
    resultOf("control.windows", control["windows"], all, (c) => c.windows),
    resultOf("control.zoneHours", control["zoneHours"], all, (c) => c.zoneHours),
  ];
  const quantiles = obj(control["peakShareQuantiles"]);
  for (const q of QUANTILES) {
    out.push(
      resultOf(
        `control.peakShareQuantiles.${q}`,
        quantiles[q],
        all,
        (c) => c.quantiles?.[q] ?? null,
      ),
    );
  }
  for (const row of arr(control["settings"])) {
    const r = obj(row);
    const key = `control.settings[minShare=${String(r["minShare"])},minProbes=${String(r["minProbes"])},minOperators=${String(r["minOperators"])}]`;
    const find = (c: ReturnType<typeof controlFigures>) =>
      c.settings.find(
        (s) =>
          s.minShare === num(r["minShare"]) &&
          s.minProbes === num(r["minProbes"]) &&
          s.minOperators === num(r["minOperators"]),
      );
    out.push(resultOf(`${key}.detected`, r["detected"], all, (c) => find(c)?.detected));
    out.push(resultOf(`${key}.falseAlarms`, r["falseAlarms"], all, (c) => find(c)?.falseAlarms));
  }
  return out;
}
