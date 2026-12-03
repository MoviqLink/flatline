// The headline of the scoreboard (Requirement 40.9 to 40.13): the few figures read first, and the
// object that the `scoreboard` tool of `mcp/outage-lab` returns as it is. `buildHeadline` is the
// only writer of it and reads the body of the same run, so it cannot hold a figure the body does
// not (Property 35). A rate is never alone: it comes with its alarms, zone-hours and exact limit.
import type { RateFigure as AccountingRate } from "./control-accounting.ts";
import { medianDelay } from "./detector-figures.ts";
import type { FalseAlarmVerdict } from "./scoreboard-calibration.ts";
import { retrievedAtFor } from "./retrieval-record.ts";
import type { RetrievalRecord } from "./retrieval-record.ts";
import type { ScoreboardBody } from "./scoreboard.ts";

export type Unit =
  | "events"
  | "count"
  | "zone-hours"
  | "alarms per 1,000 zone-hours"
  | "seconds"
  | "factor"
  | "crossings";

export interface ScoreboardFact {
  readonly value: number;
  readonly unit: Unit;
  readonly sourceId: readonly string[];
  /** End of the last window the figure covers, ISO 8601 UTC. */
  readonly observedAt: string;
  /** The latest retrieval of the fixtures of its sources, from `retrieval-record.ts`. Never the run clock. */
  readonly retrievedAt: string;
  readonly certainty: "measured" | "inferred";
}

export interface RateFigure {
  /** The estimate when alarms were seen; the exact 95 % upper limit when none was. Never a bare 0. */
  readonly rate: ScoreboardFact;
  /** The exact one-sided 95 % Poisson upper limit of the rate, always present. */
  readonly upperLimit95: ScoreboardFact;
  readonly alarms: ScoreboardFact;
  readonly zoneHours: ScoreboardFact;
  readonly isUpperBound: boolean;
  readonly boundedNotVerified: boolean;
}

export interface CalibrationHeadline {
  readonly factor: ScoreboardFact;
  readonly zoneHours: ScoreboardFact;
  readonly crossings: ScoreboardFact;
  readonly crossingBudget: ScoreboardFact;
  /** The baseline kinds of the calibration windows that had a Family, with the sentence. */
  readonly baselineKinds: readonly string[];
  readonly baselineSentence: string;
  readonly saturated: boolean;
}

export type NotRun = "not run";

export interface Headline {
  readonly gateStatus: ScoreboardBody["result"];
  readonly settingsHash: string;
  readonly eventsTotal: ScoreboardFact | NotRun;
  readonly eventsDetectedAtWatch: ScoreboardFact | NotRun;
  readonly eventsDetectedAtConfirmed: ScoreboardFact | NotRun;
  readonly falseAlarmsWatch: RateFigure | NotRun;
  readonly falseAlarmsConfirmed: RateFigure | NotRun;
  readonly falseAlarmsConfirmedTwoOrMoreBlocks: RateFigure | NotRun;
  readonly falseBlackoutAlarms: ScoreboardFact | NotRun;
  readonly medianDelaySecondsToWatch: ScoreboardFact | "not defined" | NotRun;
  readonly medianDelaySecondsToConfirmed: ScoreboardFact | "not defined" | NotRun;
  readonly controlZoneHours: ScoreboardFact | NotRun;
  readonly controlZoneHoursTwoOrMoreBlocks: ScoreboardFact | NotRun;
  readonly eventsWithGridWitness: ScoreboardFact | NotRun;
  readonly calibration: CalibrationHeadline | NotRun;
  readonly falseAlarmTarget: FalseAlarmVerdict | NotRun;
}

export const NO_SOURCE = "no witness gave data";

const unique = (xs: readonly string[]): string[] => [...new Set(xs)].sort();

export function buildHeadline(body: ScoreboardBody, retrieval: RetrievalRecord): Headline {
  const base = { gateStatus: body.result, settingsHash: body.settingsHash };
  const d = body.detector;
  const cal = body.calibration;
  if (d === undefined) {
    return {
      ...base,
      eventsTotal: "not run",
      eventsDetectedAtWatch: "not run",
      eventsDetectedAtConfirmed: "not run",
      falseAlarmsWatch: "not run",
      falseAlarmsConfirmed: "not run",
      falseAlarmsConfirmedTwoOrMoreBlocks: "not run",
      falseBlackoutAlarms: "not run",
      medianDelaySecondsToWatch: "not run",
      medianDelaySecondsToConfirmed: "not run",
      controlZoneHours: "not run",
      controlZoneHoursTwoOrMoreBlocks: "not run",
      eventsWithGridWitness: "not run",
      calibration: "not run",
      falseAlarmTarget: "not run",
    };
  }
  const events = d.detector.events;
  const acc = d.detector.accounting;
  // A Fact always names a source; when no witness gave data it says so instead of an empty list.
  const named = (ids: readonly string[]): string[] => (ids.length > 0 ? [...ids] : [NO_SOURCE]);
  const eventSources = named(unique(events.flatMap((e) => e.zones.flatMap((z) => z.sources))));
  const controlSources = named(d.detector.controlSources);
  const fact = (
    value: number,
    unit: Unit,
    sourceId: readonly string[],
    certainty: ScoreboardFact["certainty"],
  ): ScoreboardFact => ({
    value,
    unit,
    sourceId,
    observedAt: d.observedUntilUtc,
    retrievedAt: retrievedAtFor(retrieval, sourceId),
    certainty,
  });
  const rate = (r: AccountingRate): RateFigure | NotRun => {
    if (r.status === "not run" || r.upperLimitPer1000 === null || r.estimatePer1000 === null) {
      return "not run";
    }
    const unit = "alarms per 1,000 zone-hours";
    return {
      rate: fact(
        r.isUpperBound ? r.upperLimitPer1000 : r.estimatePer1000,
        unit,
        controlSources,
        "inferred",
      ),
      upperLimit95: fact(r.upperLimitPer1000, unit, controlSources, "inferred"),
      alarms: fact(r.alarms, "count", controlSources, "measured"),
      zoneHours: fact(r.zoneHours, "zone-hours", controlSources, "measured"),
      isUpperBound: r.isUpperBound,
      boundedNotVerified: r.boundedNotVerified,
    };
  };
  const delay = (level: "watch" | "confirmed"): ScoreboardFact | "not defined" => {
    const m = medianDelay(events, level);
    return m === "not defined" ? m : fact(m, "seconds", eventSources, "inferred");
  };
  const fa = acc.falseAlarms;
  const gridSources = named(
    unique(
      events
        .filter((e) => e.hasGridWitness)
        .flatMap((e) => e.zones.flatMap((z) => z.sources))
        .filter((s) => s === "energy-charts" || s === "ree"),
    ),
  );
  return {
    ...base,
    eventsTotal: fact(events.length, "events", eventSources, "measured"),
    eventsDetectedAtWatch: fact(
      events.filter((e) => e.watchDetected).length,
      "events",
      eventSources,
      "inferred",
    ),
    eventsDetectedAtConfirmed: fact(
      events.filter((e) => e.confirmedDetected).length,
      "events",
      eventSources,
      "inferred",
    ),
    falseAlarmsWatch: rate(fa.watch),
    falseAlarmsConfirmed: rate(fa.confirmed),
    falseAlarmsConfirmedTwoOrMoreBlocks: rate(fa.confirmedTwoOrMoreBlocks),
    falseBlackoutAlarms: fact(fa.falseBlackoutAlarms, "count", controlSources, "measured"),
    medianDelaySecondsToWatch: delay("watch"),
    medianDelaySecondsToConfirmed: delay("confirmed"),
    controlZoneHours: fact(acc.measurement.total, "zone-hours", controlSources, "measured"),
    controlZoneHoursTwoOrMoreBlocks: fact(
      fa.confirmedTwoOrMoreBlocks.zoneHours,
      "zone-hours",
      controlSources,
      "measured",
    ),
    eventsWithGridWitness: fact(body.gridWitnessEvents.length, "events", gridSources, "measured"),
    calibration:
      cal === undefined || cal.status !== "calibrated" || cal.factor === null
        ? "not run"
        : {
            factor: fact(cal.factor, "factor", controlSources, "inferred"),
            zoneHours: fact(cal.zoneHours ?? 0, "zone-hours", controlSources, "measured"),
            crossings: fact(cal.crossingsThatFixedIt ?? 0, "crossings", controlSources, "measured"),
            crossingBudget: fact(
              cal.allowedCrossings ?? 0,
              "crossings",
              controlSources,
              "measured",
            ),
            baselineKinds: Object.entries(cal.baselineKinds)
              .filter(([, n]) => n > 0)
              .map(([k]) => k),
            baselineSentence: cal.baselineSentence,
            saturated: cal.saturated === true,
          },
    falseAlarmTarget: body.falseAlarmVerdict ?? "not run",
  };
}
