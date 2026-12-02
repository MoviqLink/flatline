// Hand-built inputs for the scoreboard tests: a gate report from a fake file system and a detector
// report whose events and control windows are given, so that every figure has a known value.
import { accountControls } from "./control-accounting.ts";
import type { ControlWindow } from "./control-accounting.ts";
import { buildWindowLists } from "./calibration.ts";
import type { DetectorReport, VariantReport } from "./detector-report.ts";
import type { EventDetection, ZoneDetection } from "./detector-figures.ts";
import { fakeFs } from "./fake-fs.ts";
import { runGate } from "./gate.ts";
import type { GateReport } from "./gate.ts";
import { SETTINGS_TABLE_DELAY_NOTE } from "./detector-settings-table.ts";

const onset = "2025-04-28T10:33:00Z";
const quantiles = { p50: null, p90: null, p99: null, max: null };

export function gateReport(): GateReport {
  const json = {
    "reference/expected.json": {
      events: [],
      control: { windows: 0, zoneHours: 0, peakShareQuantiles: quantiles, settings: [] },
    },
    "reference/iberia-witnesses.json": { generated: { event: "e", assumedOnsetUtc: onset } },
    "reference/earlier-weeks.json": {
      windows: 0,
      zoneHours: 0,
      peakShareQuantiles: quantiles,
      settings: [],
      weeks: [],
    },
    "reference/events.json": [{ id: "e", assumedOnsetUtc: onset, countries: ["ES"] }],
  };
  return runGate(fakeFs(Object.keys(json), json));
}

export interface EventLite {
  readonly watch: boolean;
  readonly confirmed: boolean;
  readonly dWatch: number | "not defined";
  readonly dConfirmed: number | "not defined";
  readonly grid?: boolean;
}

const zone = (): ZoneDetection => ({
  zone: "ES",
  highestLevel: "none",
  firstWatchUtc: null,
  firstConfirmedUtc: null,
  delaySecondsToWatch: null,
  delaySecondsToConfirmed: null,
  kindAtFirstConfirmed: null,
  firstKind: null,
  blocksAtFirstConfirmed: [],
  baselineKind: "same_day",
  sources: ["ripe-atlas"],
  probes: 10,
  fromOnset: { delaySecondsToWatch: null, delaySecondsToConfirmed: null, kind: null },
  peakFusedDarkShare: 0,
  error: null,
});

const event = (e: EventLite, i: number): EventDetection => ({
  event: `ev${String(i)}`,
  onsetUsed: "verified",
  onsetUtc: "2025-04-28T10:33Z",
  zones: [zone()],
  watchDetected: e.watch,
  confirmedDetected: e.confirmed,
  delaySecondsToWatch: e.dWatch,
  delaySecondsToConfirmed: e.dConfirmed,
  kind: "undetermined",
  kindAtUtc: null,
  firstNonUndetermined: "undetermined throughout",
  blocksAtFirstConfirmed: [],
  baselineKind: "same_day",
  hasGridWitness: e.grid === true,
  attributionCalibration: "uncalibrated",
  peakFusedDarkShare: 0,
});

export function makeDetector(
  events: readonly EventLite[],
  windows: readonly ControlWindow[],
  calibrationBaseline: Readonly<Record<"hour_of_week" | "same_day" | "none", number>> = {
    hour_of_week: 0,
    same_day: 4,
    none: 0,
  },
): DetectorReport {
  const evs = events.map(event);
  const variant: VariantReport = {
    name: "default",
    events: evs,
    accounting: accountControls(windows),
    controlSources: ["ripe-atlas", "ioda"],
    figures: {},
  };
  return {
    calibration: {
      result: {
        status: "calibrated",
        factor: 2,
        empiricalThreshold: 20,
        allowedCrossings: 1,
        crossingsThatFixedIt: 3,
        crossingsAtThreshold: 0,
        zoneHours: 160,
        windows: [],
      },
      rows: [],
      baselineKinds: calibrationBaseline,
      missingFiles: [],
      threshold: 10,
      falseAlarmTarget: 10000,
      maxObservedStatistic: 20,
      maxBlocksWithData: 2,
      committedFactor: 2,
      committedFactorMeasured: true,
      matchesCommitted: true,
      crossingsAtCommittedThreshold: 5,
      uncalibratedThreshold: 10,
      committedThreshold: 20,
      uncalibratedCap: 10,
      baselineSentence: "Calibration and measurement both used the same-day baseline.",
    },
    observedUntilUtc: "2025-04-28T13:33:00.000Z",
    windows: buildWindowLists([]),
    windowProblems: [],
    detector: variant,
    byBaselineKind: [],
    ablation: [],
    withoutIodaRipestat: variant,
    settingsTable: {
      rows: [],
      delayNote: SETTINGS_TABLE_DELAY_NOTE,
      zoneHours: 0,
      notRunFiles: [],
    },
    magnitude: { present: false, reasons: [] },
    heartbeat: [],
    gridWitnessEvents: evs.filter((e) => e.hasGridWitness).map((e) => e.event),
    blockMap: {},
    errors: [],
    runtimeSeconds: 0,
    missingFiles: [],
  };
}
