// The detector section of `npm run validate` (Requirement 26): one typed object that task 27 writes.
// Order of work, fixed so that nothing is measured before the factor is fixed (Requirement 47):
//   1. the calibration windows, weeks 2 and 3, with the factor at 1 -> the factor;
//   2. the committed settings, which must carry that factor;
//   3. the measurement windows (Event windows of the controls, week 1) and the Event windows of the
//      Affected_Zones, for the detector and for each ablation, with exactly the same settings.
import { ABLATABLE_PIECES, ABLATION_NEUTRAL, onsetCap } from "@flatline/engine";
import type { AblatablePiece } from "@flatline/engine";
import { blockMap } from "./detector-descriptors.ts";
import { windowStart } from "./detector-bins.ts";
import {
  baselineStatement,
  buildWindowLists,
  countUpwardCrossings,
  windowListProblems,
} from "./calibration.ts";
import type { WindowLists, WindowRow, WindowWeek, ZonePath } from "./calibration.ts";
import { accountControls } from "./control-accounting.ts";
import type { ControlAccounting, ControlWindow } from "./control-accounting.ts";
import { runWindow } from "./detector-campaign.ts";
import type { Variant, WindowRunResult, ZoneResults } from "./detector-campaign.ts";
import { runCalibration } from "./detector-calibration.ts";
import type { CalibrationRun } from "./detector-calibration.ts";
import { baselineGroupOf, eventDetection, variantFigures } from "./detector-figures.ts";
import type { EventDetection } from "./detector-figures.ts";
import { heartbeatBinIndexes, heartbeatComparison } from "./detector-heartbeat.ts";
import type { HeartbeatComparisonRow } from "./detector-heartbeat.ts";
import {
  attributionCounts,
  committedSettings,
  readEvents,
  uncalibratedSettings,
} from "./detector-inputs.ts";
import { settingsTableDetection } from "./detector-settings-table.ts";
import type { SettingsTableDetection } from "./detector-settings-table.ts";
import { discoverFixtures } from "./fixture-discovery.ts";
import type { FixtureFs } from "./fixture-discovery.ts";

export interface AblationRow {
  readonly pieceRemoved: AblatablePiece | "ioda-and-ripestat";
  readonly neutralVersion: string;
  readonly figures: Readonly<Record<string, number | string>>;
  /** The figures whose value differs from the detector's; empty means "no change". */
  readonly changedFigures: readonly string[];
  readonly status: "changed" | "no change";
}

export interface VariantReport {
  readonly name: string;
  readonly events: readonly EventDetection[];
  readonly accounting: ControlAccounting;
  /** The sources that gave data in the control windows of this variant. */
  readonly controlSources: readonly string[];
  readonly figures: Readonly<Record<string, number | string>>;
}

export interface DetectorReport {
  readonly calibration: CalibrationRun & {
    readonly committedFactor: number;
    readonly committedFactorMeasured: boolean;
    readonly matchesCommitted: boolean;
    /** Crossings of the committed threshold in the same windows with the committed detector. */
    readonly crossingsAtCommittedThreshold: number;
    /** The threshold before the factor, the committed one, and the cap of the calibration detector. */
    readonly uncalibratedThreshold: number;
    readonly committedThreshold: number;
    readonly uncalibratedCap: number;
    /** Generated from the baseline kinds of the two groups; never a fixed text. */
    readonly baselineSentence: string;
  };
  /** The end of the last window any figure covers, ISO 8601 UTC. */
  readonly observedUntilUtc: string;
  readonly windows: WindowLists;
  readonly windowProblems: readonly string[];
  readonly detector: VariantReport;
  readonly byBaselineKind: readonly {
    readonly baselineKind: string;
    readonly events: number;
    readonly eventsDetectedAtWatch: number;
    readonly eventsDetectedAtConfirmed: number;
    readonly controlZoneHours: number;
    readonly watchAlarms: number;
    readonly confirmedAlarms: number;
  }[];
  readonly ablation: readonly AblationRow[];
  readonly withoutIodaRipestat: VariantReport;
  readonly settingsTable: SettingsTableDetection;
  /** No population is committed, so the magnitude is absent, with its reason (task 26). */
  readonly magnitude: { readonly present: boolean; readonly reasons: readonly string[] };
  readonly heartbeat: readonly HeartbeatComparisonRow[];
  readonly gridWitnessEvents: readonly string[];
  readonly blockMap: ReturnType<typeof blockMap>;
  readonly errors: readonly string[];
  readonly runtimeSeconds: number;
  readonly missingFiles: readonly string[];
}

const controlSourcesOf = (windows: readonly ControlWindow[]): string[] =>
  [...new Set(windows.flatMap((w) => w.sources ?? []))].sort();

function controlWindows(
  week: WindowWeek,
  runs: readonly ZoneResults[],
  variant: string,
): ControlWindow[] {
  return runs.flatMap((z) => {
    const s = z.byVariant[variant];
    if (s === undefined) return [];
    return [
      {
        event: z.event,
        week,
        zone: z.zone,
        affectedInEvent: z.affectedInEvent,
        blocksWithData: s.blocksWithData.length,
        gridWitness: s.gridWitness,
        sources: s.sources,
        baselineKind: baselineGroupOf(s),
        episodes: s.episodes.map((e) => ({
          confirmed: e.reachedConfirmed,
          kind: e.kind,
          blocks: e.blocks,
          firstConfirmedBin: e.firstConfirmedBin,
        })),
      },
    ];
  });
}

function magnitudeOf(zones: ReadonlyMap<string, ZoneResults[]>): DetectorReport["magnitude"] {
  const summaries = [...zones.values()].flat().flatMap((z) => {
    const s = z.byVariant["default"];
    return s === undefined ? [] : [s];
  });
  const reasons = new Set(
    summaries.flatMap((s) => (s.magnitudeMissingReason === null ? [] : [s.magnitudeMissingReason])),
  );
  return {
    present: summaries.some((s) => s.magnitudeMissingReason === null),
    reasons: [...reasons].sort(),
  };
}

export function runDetector(fs: FixtureFs, clock: () => number): DetectorReport {
  const started = clock();
  const events = readEvents(fs);
  const fixtures = discoverFixtures(fs, events);
  const committed = committedSettings();
  const uncal = uncalibratedSettings();
  const counts = attributionCounts(fs, committed.routesIntactThreshold);
  const missing: string[] = [];
  const errors: string[] = [];

  // 1. Calibration windows first, with the factor at 1.
  const calRun = runCalibration(
    fs,
    fixtures,
    events,
    {
      name: "default",
      config: { settings: uncal, counts, ablate: [] },
      withoutIodaRipestat: false,
    },
    uncal.onsetThresholdUncalibrated,
    uncal.falseAlarmTarget,
  );
  missing.push(...calRun.missingFiles);
  const computedFactor = calRun.result.status === "calibrated" ? calRun.result.factor : Number.NaN;

  // 2. The committed settings carry the factor; nothing below changes a setting.
  const base = { settings: committed, counts };
  const variants: Variant[] = [
    { name: "default", config: { ...base, ablate: [] }, withoutIodaRipestat: false },
    ...ABLATABLE_PIECES.map((p) => ({
      name: `without-${p}`,
      config: { ...base, ablate: [p] },
      withoutIodaRipestat: false,
    })),
    { name: "without-ioda-ripestat", config: { ...base, ablate: [] }, withoutIodaRipestat: true },
  ];
  const onlyDefault = variants.slice(0, 1);

  // 3. Event windows of the Affected_Zones, then the measurement windows.
  const eventZones = new Map<string, ZoneResults[]>();
  const controls = new Map<string, ControlWindow[]>(variants.map((v) => [v.name, []]));
  const paths: ZonePath[] = [];
  const rows: WindowRow[] = [];
  let heartbeat: HeartbeatComparisonRow[] = [];
  const note = (r: WindowRunResult): void => {
    missing.push(...r.missing);
    for (const z of r.zones) {
      for (const [v, s] of Object.entries(z.byVariant)) {
        if (s.error !== null)
          errors.push(`${r.event}/${String(r.week)}/${z.zone}/${v}: ${s.error}`);
      }
    }
  };
  for (const spec of events) {
    const fx = fixtures.find((f) => f.event === spec.id);
    if (fx === undefined) continue;
    const start = windowStart(spec.onset, 0);
    const idx = new Set(heartbeatBinIndexes(spec.onset, start).values());
    const w0 = runWindow(fs, fx, spec.onset, 0, "affected", variants, {
      onset: spec.verifiedOnset ?? spec.onset,
      keepStateAt: spec.id === "iberia" ? idx : new Set(),
    });
    note(w0);
    eventZones.set(spec.id, [...w0.zones]);
    if (spec.id === "iberia") {
      const byZone = new Map(
        w0.zones.flatMap((z) =>
          z.byVariant["default"] === undefined ? [] : [[z.zone, z.byVariant["default"]] as const],
        ),
      );
      heartbeat = heartbeatComparison(fs, spec.onset, start, byZone, committed);
    }
    const c0 = runWindow(fs, fx, spec.onset, 0, "controls", variants);
    note(c0);
    rows.push({ event: spec.id, week: 0, zones: c0.zones.length, zoneHours: c0.zones.length * 8 });
    for (const v of variants) controls.get(v.name)?.push(...controlWindows(0, c0.zones, v.name));
    const w1 = runWindow(fs, fx, spec.onset, 1, "all", variants);
    note(w1);
    rows.push({ event: spec.id, week: 1, zones: w1.zones.length, zoneHours: w1.zones.length * 8 });
    for (const v of variants) controls.get(v.name)?.push(...controlWindows(1, w1.zones, v.name));
    // Weeks 2 and 3 again, with the committed detector: the list of alerts of those weeks and the
    // check of the crossings. They are calibration windows and carry no false-alarm figure.
    for (const week of [2, 3] as const) {
      const wk = runWindow(fs, fx, spec.onset, week, "all", onlyDefault);
      note(wk);
      controls.get("default")?.push(...controlWindows(week, wk.zones, "default"));
      for (const z of wk.zones) {
        const s = z.byVariant["default"];
        if (s !== undefined)
          paths.push({ event: spec.id, week, zone: z.zone, statistic: s.statistic });
      }
    }
  }

  const reports = new Map<string, VariantReport>();
  for (const v of variants) {
    const detections = events.map((spec) =>
      eventDetection(
        spec,
        eventZones.get(spec.id) ?? [],
        v.name,
        fixtures.find((f) => f.event === spec.id)?.grid.hasGridWitness ?? false,
      ),
    );
    const windows = controls.get(v.name) ?? [];
    const accounting = accountControls(windows);
    reports.set(v.name, {
      name: v.name,
      events: detections,
      accounting,
      controlSources: controlSourcesOf(windows),
      figures: variantFigures(detections, accounting),
    });
  }
  const detector = reports.get("default") as VariantReport;
  const ablation: AblationRow[] = [...ABLATABLE_PIECES].map((p) => {
    const r = reports.get(`without-${p}`) as VariantReport;
    const changed = Object.keys(detector.figures).filter(
      (k) => r.figures[k] !== detector.figures[k],
    );
    return {
      pieceRemoved: p,
      neutralVersion: ABLATION_NEUTRAL[p],
      figures: r.figures,
      changedFigures: changed,
      status: changed.length === 0 ? "no change" : "changed",
    };
  });

  const lists = buildWindowLists([
    ...calRun.rows,
    ...rows.map((r) => ({ ...r, week: r.week as WindowWeek })),
  ]);
  const pairs = events.flatMap((e) =>
    ([0, 1, 2, 3] as const).map((week) => ({ event: e.id, week })),
  );
  const byKind = new Map<
    string,
    { n: number; w: number; c: number; hours: number; wa: number; ca: number }
  >();
  const bucket = (
    k: string,
  ): { n: number; w: number; c: number; hours: number; wa: number; ca: number } => {
    let b = byKind.get(k);
    if (b === undefined) byKind.set(k, (b = { n: 0, w: 0, c: 0, hours: 0, wa: 0, ca: 0 }));
    return b;
  };
  for (const e of detector.events) {
    const b = bucket(e.baselineKind);
    b.n += 1;
    if (e.watchDetected) b.w += 1;
    if (e.confirmedDetected) b.c += 1;
  }
  for (const w of (controls.get("default") ?? []).filter((x) => x.week <= 1)) {
    const b = bucket(w.baselineKind);
    b.hours += 8;
    b.wa += w.episodes.length;
    b.ca += w.episodes.filter((e) => e.confirmed).length;
  }
  const checkCrossings = countUpwardCrossings(paths, committed.onsetThreshold);
  const gridEvents = fixtures.filter((f) => f.grid.hasGridWitness).map((f) => f.event);
  const measurementKinds = [...byKind].filter(([, b]) => b.n > 0 || b.hours > 0).map(([k]) => k);
  const calibrationKinds = Object.entries(calRun.baselineKinds)
    .filter(([, n]) => n > 0)
    .map(([k]) => k);
  const lastOnset = Math.max(0, ...events.map((e) => e.onset));
  return {
    calibration: {
      ...calRun,
      committedFactor: committed.onsetCalibrationFactor,
      committedFactorMeasured: committed.onsetCalibrationFactor !== 1,
      matchesCommitted: Math.abs(computedFactor - committed.onsetCalibrationFactor) <= 1e-12,
      crossingsAtCommittedThreshold: checkCrossings,
      uncalibratedThreshold: uncal.onsetThreshold,
      committedThreshold: committed.onsetThreshold,
      uncalibratedCap: onsetCap(uncal),
      baselineSentence: baselineStatement(calibrationKinds, measurementKinds),
    },
    observedUntilUtc: new Date((lastOnset + 3 * 3600) * 1000).toISOString(),
    windows: lists,
    windowProblems: windowListProblems(lists, pairs),
    detector,
    byBaselineKind: [...byKind].map(([k, b]) => ({
      baselineKind: k,
      events: b.n,
      eventsDetectedAtWatch: b.w,
      eventsDetectedAtConfirmed: b.c,
      controlZoneHours: b.hours,
      watchAlarms: b.wa,
      confirmedAlarms: b.ca,
    })),
    ablation,
    withoutIodaRipestat: reports.get("without-ioda-ripestat") as VariantReport,
    settingsTable: settingsTableDetection(fs, fixtures, events),
    magnitude: magnitudeOf(eventZones),
    heartbeat,
    gridWitnessEvents: gridEvents,
    blockMap: blockMap(),
    errors,
    runtimeSeconds: Math.round((clock() - started) / 100) / 10,
    missingFiles: [...new Set(missing)].sort(),
  };
}
