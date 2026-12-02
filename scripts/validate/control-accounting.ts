// Control accounting (Requirements 26.6 to 26.10, 40, 47): zone-hours by the number of
// independent Blocks with data, false alarms by Level and kind with the exact Poisson upper limit,
// and the list of every `confirmed` in a control. Pure functions over plain summaries, so a test
// can hand-build a control set with a known count of false alarms.
//
// What counts as an alarm: one Episode that reaches the Level inside a zone window counts once
// for that Level, and a `confirmed` Episode also counts as a `watch`.
import type { Kind } from "@flatline/engine";
import { windowGroup } from "./calibration.ts";
import type { WindowGroup, WindowWeek } from "./calibration.ts";
import { VERIFIED_ZONE_HOURS, poissonUpperMean } from "./poisson.ts";

export const ZONE_WINDOW_HOURS = 8;

/** A window used the hour-of-week baseline when any Family did, else the same-day one, else none. */
export type BaselineGroup = "hour_of_week" | "same_day" | "none";

export const CONFIRMED_LIST_NOTE =
  "Nobody looked up what happened in these weeks, and an entry may be a real disruption. Each entry is a candidate to check by hand; the false-alarm figures are an upper reading.";

/** One control zone window with what the detector did in it. */
export interface ControlWindow {
  readonly event: string;
  readonly week: WindowWeek;
  readonly zone: string;
  /** The country is an Affected_Zone of this Event (only possible in an earlier week). */
  readonly affectedInEvent: boolean;
  /** Number of independent Blocks with data (Requirement 40.1). */
  readonly blocksWithData: number;
  readonly gridWitness: boolean;
  /** The sources that gave data in the window, for the `sourceId` of a Fact. */
  readonly sources?: readonly string[];
  /** The baseline the window used; "none" when no Family had a usable baseline. */
  readonly baselineKind: BaselineGroup;
  readonly episodes: readonly {
    readonly confirmed: boolean;
    readonly kind: Kind | null;
    readonly blocks: readonly string[];
    readonly firstConfirmedBin: number | null;
  }[];
}

export interface Strata {
  readonly total: number;
  readonly zero: number;
  readonly one: number;
  readonly two: number;
  readonly threeOrMore: number;
  /** Counted separately, not one of the four strata above (Requirement 40.2). */
  readonly withGridWitness: number;
}

export interface RateFigure {
  readonly alarms: number;
  readonly zoneHours: number;
  /** `alarms / zoneHours` per 1,000 zone-hours; null when there are no zone-hours. */
  readonly estimatePer1000: number | null;
  /** Exact one-sided 95 % Poisson upper limit per 1,000 zone-hours; 2.996 / N × 1000 for none. */
  readonly upperLimitPer1000: number | null;
  /** True when no alarm was seen: the printed figure is the bound, never zero. */
  readonly isUpperBound: boolean;
  /** Fewer than 10,000 zone-hours: the target is bounded but not verified (Requirement 26.9). */
  readonly boundedNotVerified: boolean;
  /** "not run" when there are no zone-hours to divide by. */
  readonly status: "ok" | "not run";
}

export function rateFigure(alarms: number, zoneHours: number): RateFigure {
  if (!(zoneHours > 0)) {
    return {
      alarms,
      zoneHours,
      estimatePer1000: null,
      upperLimitPer1000: null,
      isUpperBound: alarms === 0,
      boundedNotVerified: true,
      status: "not run",
    };
  }
  return {
    alarms,
    zoneHours,
    estimatePer1000: (alarms / zoneHours) * 1000,
    upperLimitPer1000: (poissonUpperMean(alarms) / zoneHours) * 1000,
    isUpperBound: alarms === 0,
    boundedNotVerified: zoneHours < VERIFIED_ZONE_HOURS,
    status: "ok",
  };
}

export function strata(windows: readonly ControlWindow[]): Strata {
  const hours = (pick: (w: ControlWindow) => boolean): number =>
    windows.filter(pick).length * ZONE_WINDOW_HOURS;
  return {
    total: hours(() => true),
    zero: hours((w) => w.blocksWithData === 0),
    one: hours((w) => w.blocksWithData === 1),
    two: hours((w) => w.blocksWithData === 2),
    threeOrMore: hours((w) => w.blocksWithData >= 3),
    withGridWitness: hours((w) => w.gridWitness),
  };
}

export interface ConfirmedInControl {
  readonly event: string;
  readonly week: WindowWeek;
  readonly country: string;
  readonly affectedInEvent: boolean;
  readonly group: WindowGroup;
  readonly kind: Kind;
  readonly blocks: readonly string[];
  readonly firstConfirmedBin: number | null;
}

const KINDS: readonly Kind[] = ["electrical", "internet_disruption", "undetermined"];

export interface ControlAccounting {
  readonly eventWindowControls: Strata;
  readonly earlierWeek1: Strata;
  readonly earlierWeeks2and3: Strata;
  /** Event-window controls plus week 1: the denominators of every false-alarm figure. */
  readonly measurement: Strata;
  readonly falseAlarms: {
    readonly watch: RateFigure;
    readonly confirmed: RateFigure;
    readonly confirmedTwoOrMoreBlocks: RateFigure;
    readonly confirmedByKind: Readonly<Record<Kind, RateFigure>>;
    /** A confirmed of kind electrical in a control (Requirement 40.5). */
    readonly falseBlackoutAlarms: number;
    readonly inAffectedZones: { readonly watch: number; readonly confirmed: number };
  };
  /** Every confirmed in a control, in both groups (Requirement 40.7). */
  readonly confirmedList: readonly ConfirmedInControl[];
  readonly confirmedListNote: string;
  /** Windows whose summary contradicts the rule that one Block cannot reach confirmed. */
  readonly inconsistent: readonly string[];
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * `windows` holds every control zone window of both groups: week 0 holds the R7 Control_Zones
 * only, weeks 1 to 3 hold every Earlier_Week_Control_Zone, affected zones included.
 */
export function accountControls(windows: readonly ControlWindow[]): ControlAccounting {
  const measurement = windows.filter((w) => windowGroup(w.week) === "measurement");
  const alarms = (
    ws: readonly ControlWindow[],
    pick: (e: ControlWindow["episodes"][number]) => boolean,
  ): number => sum(ws.map((w) => w.episodes.filter(pick).length));
  const confirmed = (e: ControlWindow["episodes"][number]): boolean => e.confirmed;
  const hours = strata(measurement);
  const twoPlus = measurement.filter((w) => w.blocksWithData >= 2);
  const byKind = Object.fromEntries(
    KINDS.map((k) => [
      k,
      rateFigure(
        alarms(measurement, (e) => e.confirmed && e.kind === k),
        hours.total,
      ),
    ]),
  ) as Record<Kind, RateFigure>;
  const inAffected = measurement.filter((w) => w.affectedInEvent);
  const list: ConfirmedInControl[] = windows.flatMap((w) =>
    w.episodes.filter(confirmed).map((e) => ({
      event: w.event,
      week: w.week,
      country: w.zone,
      affectedInEvent: w.affectedInEvent,
      group: windowGroup(w.week),
      kind: e.kind ?? "undetermined",
      blocks: e.blocks,
      firstConfirmedBin: e.firstConfirmedBin,
    })),
  );
  const inconsistent = windows
    .filter((w) => w.blocksWithData < 2 && w.episodes.some(confirmed))
    .map((w) => `${w.event}/${String(w.week)}/${w.zone}`);
  return {
    eventWindowControls: strata(measurement.filter((w) => w.week === 0)),
    earlierWeek1: strata(measurement.filter((w) => w.week === 1)),
    earlierWeeks2and3: strata(windows.filter((w) => windowGroup(w.week) === "calibration")),
    measurement: hours,
    falseAlarms: {
      watch: rateFigure(
        alarms(measurement, () => true),
        hours.total,
      ),
      confirmed: rateFigure(alarms(measurement, confirmed), hours.total),
      confirmedTwoOrMoreBlocks: rateFigure(alarms(twoPlus, confirmed), strata(twoPlus).total),
      confirmedByKind: byKind,
      falseBlackoutAlarms: byKind.electrical.alarms,
      inAffectedZones: {
        watch: alarms(inAffected, () => true),
        confirmed: alarms(inAffected, confirmed),
      },
    },
    confirmedList: list,
    confirmedListNote: CONFIRMED_LIST_NOTE,
    inconsistent,
  };
}
