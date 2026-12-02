// The heartbeat comparison on the Iberian Event (Requirement 26.20): the `silentShare` of
// `reference/METHOD.md` beside the detector's own count of devices with a known rhythm that are
// silent, with the Silence_Margin used. The two are different measurements: the reference counts
// devices that reported before the onset and not in one fixed hour; the detector judges each
// device against its own usual interval, so they are shown side by side and never merged.
import { countHeartbeat, evaluationTime } from "@flatline/engine";
import type { DetectorSettings, HeartbeatDevice } from "@flatline/engine";
import { BIN_SECONDS } from "./detector-bins.ts";
import type { ZoneRunSummary } from "./detector-run.ts";
import type { FixtureFs } from "./fixture-discovery.ts";

/** Minutes after the onset at which the detector is read; the reference window is 30 to 90. */
export const HEARTBEAT_MINUTES: readonly number[] = [30, 60, 90];

export interface HeartbeatComparisonRow {
  readonly witness: "sensorCommunity" | "wspr";
  readonly zone: string;
  readonly reference: {
    readonly devices: number;
    readonly reportingBefore: number;
    readonly reportingAfter: number;
    readonly silentShare: number | null;
  } | null;
  readonly detector: readonly {
    readonly minutesAfterOnset: number;
    readonly knownRhythmDevices: number;
    readonly silent: number;
    readonly silentShare: number | null;
  }[];
  readonly silenceMargin: number;
}

const FAMILY = { sensorCommunity: "citizen-sensors", wspr: "radio" } as const;

/** The bin indexes whose state the run must keep for this comparison. */
export function heartbeatBinIndexes(onset: number, start: number): Map<number, number> {
  return new Map(
    HEARTBEAT_MINUTES.map((m) => [m, Math.floor((onset + m * 60 - start) / BIN_SECONDS)]),
  );
}

interface RefZone {
  devices?: number;
  reportingBefore?: number;
  reportingAfter?: number;
  silentShare?: number | null;
}

export function heartbeatComparison(
  fs: FixtureFs,
  onset: number,
  start: number,
  summaries: ReadonlyMap<string, ZoneRunSummary>,
  settings: DetectorSettings,
): HeartbeatComparisonRow[] {
  const reference = fs.readJson("reference/iberia-witnesses.json") as Record<
    string,
    { zones?: Record<string, RefZone> }
  >;
  const rows: HeartbeatComparisonRow[] = [];
  const indexes = heartbeatBinIndexes(onset, start);
  for (const witness of ["sensorCommunity", "wspr"] as const) {
    for (const [zone, ref] of Object.entries(reference[witness]?.zones ?? {})) {
      const summary = summaries.get(zone);
      if (summary === undefined) continue;
      const detector = HEARTBEAT_MINUTES.map((minutes) => {
        const i = indexes.get(minutes) ?? -1;
        const rings = summary.states.get(i)?.core.families[FAMILY[witness]]?.gapRings ?? {};
        const devices: HeartbeatDevice[] = Object.keys(rings)
          .sort()
          .map((id) => {
            const r = rings[id];
            return { state: r as NonNullable<typeof r>, source: r?.source ?? "" };
          });
        const bin = start + i * BIN_SECONDS;
        const c = countHeartbeat(devices, evaluationTime(bin), settings);
        return {
          minutesAfterOnset: minutes,
          knownRhythmDevices: c.n,
          silent: c.k,
          silentShare: c.n === 0 ? null : Math.round((c.k / c.n) * 1000) / 1000,
        };
      });
      rows.push({
        witness,
        zone,
        reference: {
          devices: ref.devices ?? 0,
          reportingBefore: ref.reportingBefore ?? 0,
          reportingAfter: ref.reportingAfter ?? 0,
          silentShare: ref.silentShare ?? null,
        },
        detector,
        silenceMargin: settings.silenceMargin,
      });
    }
  }
  return rows;
}
