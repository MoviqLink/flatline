// The earlier-week controls of `reference/earlier-weeks.json` (Requirements 31, 38, 10.13).
// Every pair `connections.minus<K>w.json.gz` + `probes.minus<K>w.json.gz` is committed, so an
// absent or half-present pair is "not run" and also a failure of the gate (Requirement 31.9).
import type { ComparisonResult } from "./compare.ts";
import type { EventFixtures, FixtureFs, WeekOffset } from "./fixture-discovery.ts";
import { missingOf } from "./fixture-discovery.ts";
import { arr, firstBlocked, num, obj, resultOf, str } from "./gate-support.ts";
import type { Json } from "./gate-support.ts";
import { earlierWeekFigures, isoUtc, loadProbeZones } from "./wiring.ts";
import type { EarlierWeekZone, EarlierWeeksSummary, Loaded, ProbeZones } from "./wiring.ts";

export interface EarlierWeekControl {
  readonly event: string;
  readonly week: WeekOffset;
  /** True when both files were read and parsed. */
  readonly ran: boolean;
  /** The witnesses this control used (Requirement 31.8). */
  readonly witnesses: readonly string[];
  /** Absent files, named. */
  readonly missing: readonly string[];
}

export interface EarlierGate {
  readonly comparisons: ComparisonResult[];
  readonly controls: EarlierWeekControl[];
  /** The absent files of the committed pairs: each one fails the gate. */
  readonly requiredMissing: string[];
}

const ZONE_FIELDS = [
  "event",
  "week",
  "country",
  "affectedInEvent",
  "probesConnected",
  "peakDisconnected20min",
  "peakShare",
  "operatorsInPeak",
  "peakWindowStartUtc",
] as const;

/** A zone as `reference/earlier-weeks.json` writes it. */
function asReference(z: EarlierWeekZone): Json {
  return {
    event: z.event,
    week: z.week,
    country: z.cc,
    affectedInEvent: z.affectedInEvent,
    probesConnected: z.probesConnected,
    peakDisconnected20min: z.peakDisconnected20min,
    peakShare: z.peakShare,
    operatorsInPeak: z.operatorsInPeak,
    peakWindowStartUtc: isoUtc(z.peakWindowStartUtc),
  };
}

function listResults(
  path: string,
  expected: readonly unknown[],
  summary: Loaded<EarlierWeeksSummary>,
  pick: (s: EarlierWeeksSummary) => readonly EarlierWeekZone[],
): ComparisonResult[] {
  const out = [resultOf(`${path}.length`, expected.length, summary, (s) => pick(s).length)];
  expected.forEach((raw, i) => {
    const row = obj(raw);
    for (const field of ZONE_FIELDS) {
      if (!(field in row)) continue;
      out.push(
        resultOf(`${path}[${i}].${field}`, row[field], summary, (s) => {
          const z = pick(s)[i];
          return z === undefined ? undefined : asReference(z)[field];
        }),
      );
    }
  });
  return out;
}

export function earlierComparisons(
  reference: Json,
  eventOrder: readonly string[],
  onsets: ReadonlyMap<string, number>,
  fixtures: ReadonlyMap<string, EventFixtures>,
  fs: FixtureFs,
): EarlierGate {
  const controls: EarlierWeekControl[] = [];
  const requiredMissing: string[] = [];
  const loadedPairs: Loaded<ProbeZones>[] = [];
  const inputs: {
    event: string;
    week: WeekOffset;
    onset: number;
    countries: readonly string[];
    zones: ProbeZones;
  }[] = [];
  const pairLoaded = new Map<string, Loaded<ProbeZones>>();

  for (const event of eventOrder) {
    const fx = fixtures.get(event);
    const onset = onsets.get(event);
    if (fx === undefined || onset === undefined) continue;
    for (const pair of fx.ripeAtlasEarlier) {
      const missing = missingOf(pair.connections, pair.probes);
      requiredMissing.push(...missing);
      const loaded = loadProbeZones(fs, pair.connections, pair.probes);
      loadedPairs.push(loaded);
      pairLoaded.set(`${event}/${pair.week}`, loaded);
      const witnesses = ["ripe-atlas"];
      const iodaControls = fx.iodaControls.find((c) => c.week === pair.week);
      if (iodaControls?.file.present === true) witnesses.push("ioda");
      if (fx.grid.hasGridWitness) witnesses.push("grid");
      controls.push({ event, week: pair.week, ran: loaded.kind === "ok", witnesses, missing });
      if (loaded.kind === "ok") {
        inputs.push({
          event,
          week: pair.week,
          onset,
          countries: fx.countries,
          zones: loaded.value,
        });
      }
    }
  }

  const blocked = firstBlocked(loadedPairs);
  const summary: Loaded<EarlierWeeksSummary> =
    blocked !== null ? blocked : { kind: "ok", value: earlierWeekFigures(inputs, eventOrder) };
  const out: ComparisonResult[] = [
    resultOf("earlierWeeks.windows", reference["windows"], summary, (s) => s.windows),
    resultOf("earlierWeeks.zoneHours", reference["zoneHours"], summary, (s) => s.zoneHours),
  ];
  const quantiles = obj(reference["peakShareQuantiles"]);
  for (const q of ["p50", "p90", "p99", "max"] as const) {
    out.push(
      resultOf(
        `earlierWeeks.peakShareQuantiles.${q}`,
        quantiles[q],
        summary,
        (s) => s.peakShareQuantiles?.[q] ?? null,
      ),
    );
  }
  for (const raw of arr(reference["settings"])) {
    const r = obj(raw);
    const key = `earlierWeeks.settings[minShare=${String(r["minShare"])},minProbes=${String(r["minProbes"])},minOperators=${String(r["minOperators"])}]`;
    const row = (s: EarlierWeeksSummary) =>
      s.settings.find(
        (x) =>
          x.minShare === num(r["minShare"]) &&
          x.minProbes === num(r["minProbes"]) &&
          x.minOperators === num(r["minOperators"]),
      );
    out.push(resultOf(`${key}.falseAlarms`, r["falseAlarms"], summary, (s) => row(s)?.falseAlarms));
    out.push(
      resultOf(
        `${key}.ofWhichInAffectedCountries`,
        r["ofWhichInAffectedCountries"],
        summary,
        (s) => row(s)?.ofWhichInAffectedCountries,
      ),
    );
  }
  for (const raw of arr(reference["weeks"])) {
    const w = obj(raw);
    const event = str(w["event"]);
    const week = num(w["week"]);
    const key = `earlierWeeks.weeks[${event}/${String(week)}]`;
    const own = pairLoaded.get(`${event}/${String(week)}`);
    const weekSummary: Loaded<EarlierWeeksSummary> =
      own === undefined
        ? {
            kind: "not_run",
            files: [`fixtures/ripe-atlas/${event}/connections.minus${String(week)}w.json.gz`],
          }
        : own.kind === "ok"
          ? {
              kind: "ok",
              value: earlierWeekFigures(
                inputs.filter((i) => i.event === event && i.week === week),
                eventOrder,
              ),
            }
          : own;
    const row = (s: EarlierWeeksSummary) =>
      s.weeks.find((x) => x.event === event && x.week === week);
    const window = arr(w["windowUtc"]);
    out.push(resultOf(`${key}.zones`, w["zones"], weekSummary, (s) => row(s)?.zones));
    out.push(resultOf(`${key}.zoneHours`, w["zoneHours"], weekSummary, (s) => row(s)?.zoneHours));
    out.push(
      resultOf(`${key}.windowStartUtc`, window[0], weekSummary, (s) => {
        const r = row(s);
        return r === undefined ? undefined : isoUtc(r.windowStartUtc);
      }),
    );
    out.push(
      resultOf(`${key}.windowEndUtc`, window[1], weekSummary, (s) => {
        const r = row(s);
        return r === undefined ? undefined : isoUtc(r.windowEndUtc);
      }),
    );
  }
  out.push(
    ...listResults(
      "earlierWeeks.affectedCountriesInEarlierWeeks",
      arr(reference["affectedCountriesInEarlierWeeks"]),
      summary,
      (s) => s.affectedCountriesInEarlierWeeks,
    ),
  );
  out.push(
    ...listResults(
      "earlierWeeks.highestPeaks",
      arr(reference["highestPeaks"]),
      summary,
      (s) => s.highestPeaks,
    ),
  );
  return { comparisons: out, controls, requiredMissing };
}
