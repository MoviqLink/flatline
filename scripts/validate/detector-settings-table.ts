// The settings table of Requirement 7.4 read as a detector (Requirements 26.22, 26.23): for each of
// the eight rows, the Events detected out of Events and the false alarms per 1,000 zone-hours on
// the measurement windows, with the delay printed as "not defined" because the table has no onset
// time. It uses the probe statistic only; no detector variant is involved.
import { earlierWeekZones, probeStatistic, settingsTable } from "@flatline/engine";
import type { ZoneProbeFigures } from "@flatline/engine";
import { rateFigure } from "./control-accounting.ts";
import type { RateFigure } from "./control-accounting.ts";
import { MIN_CONNECTED_PROBES } from "./detector-campaign.ts";
import type { EventSpec } from "./detector-inputs.ts";
import type { EventFixtures, FixtureFs } from "./fixture-discovery.ts";
import { loadProbeZones } from "./wiring.ts";

export interface SettingsTableDetectionRow {
  readonly minShare: number;
  readonly minProbes: number;
  readonly minOperators: number;
  readonly eventsDetected: number;
  readonly eventsTotal: number;
  readonly falseAlarms: RateFigure;
  readonly delay: "not defined";
}

export interface SettingsTableDetection {
  readonly rows: readonly SettingsTableDetectionRow[];
  /** Said once, next to the table (Requirement 26.23). */
  readonly delayNote: string;
  /** Event windows of the Control_Zones plus week 1: the denominator of every row. */
  readonly zoneHours: number;
  readonly notRunFiles: readonly string[];
}

export const SETTINGS_TABLE_DELAY_NOTE =
  "This table has no onset time: it looks at the peak of one window, so a detection delay is not defined.";

const figures = (
  zones: ReadonlyMap<
    string,
    { probesConnected: number; downEvents: Parameters<typeof probeStatistic>[0] }
  >,
  onset: number,
  keep: (cc: string, connected: number) => boolean,
): ZoneProbeFigures[] =>
  [...zones].flatMap(([cc, z]) => {
    if (!keep(cc, z.probesConnected)) return [];
    const p = probeStatistic(z.downEvents, z.probesConnected, onset);
    return [
      {
        cc,
        probesConnected: z.probesConnected,
        peakShare: p.peakShare,
        peakDisconnected20min: p.peakDisconnected20min,
        operatorsInPeak: p.operatorsInPeak,
      },
    ];
  });

export function settingsTableDetection(
  fs: FixtureFs,
  fixtures: readonly EventFixtures[],
  events: readonly EventSpec[],
): SettingsTableDetection {
  const affectedByEvent: ZoneProbeFigures[][] = [];
  const controls: ZoneProbeFigures[] = [];
  const missing: string[] = [];
  for (const spec of events) {
    const fx = fixtures.find((f) => f.event === spec.id);
    if (fx === undefined) continue;
    const listed = new Set(spec.countries);
    const w0 = loadProbeZones(fs, fx.ripeAtlas.connections, fx.ripeAtlas.probes);
    if (w0.kind === "ok") {
      affectedByEvent.push(figures(w0.value, spec.onset, (cc) => listed.has(cc)));
      controls.push(
        ...figures(w0.value, spec.onset, (cc, n) => !listed.has(cc) && n >= MIN_CONNECTED_PROBES),
      );
    } else if (w0.kind === "not_run") missing.push(...w0.files);
    const e1 = fx.ripeAtlasEarlier.find((e) => e.week === 1);
    const w1 = e1 === undefined ? null : loadProbeZones(fs, e1.connections, e1.probes);
    if (w1?.kind === "ok") {
      const input = [...w1.value].map(([cc, z]) => ({ cc, ...z, affectedInEvent: listed.has(cc) }));
      controls.push(...earlierWeekZones(spec.id, 1, spec.onset, input));
    } else if (w1?.kind === "not_run") missing.push(...w1.files);
  }
  const hours = controls.length * 8;
  const falseRows = settingsTable([], controls);
  const rows = falseRows.map((row, i) => ({
    minShare: row.minShare,
    minProbes: row.minProbes,
    minOperators: row.minOperators,
    eventsDetected: affectedByEvent.filter((zs) => settingsTable(zs, [])[i]?.detected.length !== 0)
      .length,
    eventsTotal: events.length,
    falseAlarms: rateFigure(row.falseAlarms, hours),
    delay: "not defined" as const,
  }));
  return {
    rows,
    delayNote: SETTINGS_TABLE_DELAY_NOTE,
    zoneHours: hours,
    notRunFiles: [...new Set(missing)].sort(),
  };
}
