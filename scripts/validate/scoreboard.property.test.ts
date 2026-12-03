import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import type { ControlWindow } from "./control-accounting.ts";
import { median } from "./detector-figures.ts";
import { figuresMissingFrom } from "./scoreboard-figures.ts";
import { RETRIEVAL_RECORD as RETRIEVAL } from "./retrieval-record.ts";
import { buildScoreboard, renderJson, renderMarkdown } from "./scoreboard.ts";
import type { Scoreboard } from "./scoreboard.ts";
import type { RateFigure, ScoreboardFact } from "./scoreboard-headline.ts";
import { gateReport, makeDetector } from "./scoreboard-testkit.ts";
import type { EventLite } from "./scoreboard-testkit.ts";

const gate = gateReport();

const eventArb: fc.Arbitrary<EventLite> = fc
  .record({
    watch: fc.boolean(),
    confirmed: fc.boolean(),
    dWatch: fc.integer({ min: -600, max: 1800 }),
    dConfirmed: fc.integer({ min: -600, max: 1800 }),
    grid: fc.boolean(),
  })
  .map((e) => ({
    ...e,
    confirmed: e.watch && e.confirmed,
    dWatch: e.watch ? e.dWatch : ("not defined" as const),
    dConfirmed: e.watch && e.confirmed ? e.dConfirmed : ("not defined" as const),
  }));

const episodeArb = fc.record({
  confirmed: fc.boolean(),
  kind: fc.constantFrom("electrical", "internet_disruption", "undetermined"),
  blocks: fc.constant(["atlas", "ioda"]),
  firstConfirmedBin: fc.constant(1),
});

const windowArb: fc.Arbitrary<ControlWindow> = fc
  .record({
    week: fc.constantFrom(0, 1, 2, 3),
    zone: fc.constantFrom("FR", "DE", "ES", "PT"),
    blocksWithData: fc.integer({ min: 0, max: 4 }),
    episodes: fc.array(episodeArb, { maxLength: 3 }),
  })
  .map((w) => ({
    ...w,
    event: "ev0",
    affectedInEvent: false,
    gridWitness: false,
    baselineKind: "same_day" as const,
    // one Block cannot reach confirmed
    episodes:
      w.blocksWithData < 2 ? w.episodes.map((e) => ({ ...e, confirmed: false })) : w.episodes,
  }));

const runArb = fc.tuple(
  fc.array(eventArb, { maxLength: 13 }),
  fc.array(windowArb, { maxLength: 40 }),
);
const sbOf = ([events, windows]: [EventLite[], ControlWindow[]]): Scoreboard =>
  buildScoreboard(gate, "hash-p", RETRIEVAL, makeDetector(events, windows));

const LIMIT_NONE = -Math.log(0.05);

function checkRate(r: RateFigure | "not run", alarms: number, hours: number): void {
  if (hours === 0) return expect(r).toBe("not run");
  if (r === "not run") throw new Error("expected a figure");
  expect(r.alarms.value).toBe(alarms);
  expect(r.zoneHours.value).toBe(hours);
  expect(r.isUpperBound).toBe(alarms === 0);
  expect(r.boundedNotVerified).toBe(hours < 10_000);
  if (alarms > 0) expect(r.rate.value).toBeCloseTo((alarms / hours) * 1000, 9);
  else {
    expect(r.rate.value).toBeCloseTo((LIMIT_NONE / hours) * 1000, 9);
    expect(r.rate.value).toBeGreaterThan(0);
  }
  expect(r.upperLimit95.value).toBeGreaterThanOrEqual(r.rate.value - 1e-12);
}

describe("Property 35: the headline says what the body says", () => {
  it("equals the figures recomputed from the events and the windows, field by field", () => {
    fc.assert(
      fc.property(runArb, ([events, windows]) => {
        const sb = sbOf([events, windows]);
        const h = sb.headline;
        const measured = windows.filter((w) => w.week <= 1);
        const alarms = (pick: (w: ControlWindow) => number): number =>
          measured.reduce((s, w) => s + pick(w), 0);
        const two = measured.filter((w) => w.blocksWithData >= 2);
        const confirmedIn = (ws: ControlWindow[]): number =>
          ws.reduce((s, w) => s + w.episodes.filter((e) => e.confirmed).length, 0);
        expect(h.gateStatus).toBe(sb.result);
        expect(h.settingsHash).toBe(sb.settingsHash);
        expect(h.eventsTotal).toMatchObject({ value: events.length });
        expect(h.eventsDetectedAtWatch).toMatchObject({
          value: events.filter((e) => e.watch).length,
        });
        expect(h.eventsDetectedAtConfirmed).toMatchObject({
          value: events.filter((e) => e.confirmed).length,
        });
        checkRate(
          h.falseAlarmsWatch,
          alarms((w) => w.episodes.length),
          measured.length * 8,
        );
        checkRate(h.falseAlarmsConfirmed, confirmedIn(measured), measured.length * 8);
        checkRate(h.falseAlarmsConfirmedTwoOrMoreBlocks, confirmedIn(two), two.length * 8);
        const electrical = measured.reduce(
          (s, w) => s + w.episodes.filter((e) => e.confirmed && e.kind === "electrical").length,
          0,
        );
        expect(h.falseBlackoutAlarms).toMatchObject({ value: electrical });
        const delays = (key: "dWatch" | "dConfirmed"): number[] =>
          events.flatMap((e) => (typeof e[key] === "number" ? [e[key]] : []));
        for (const [field, key] of [
          ["medianDelaySecondsToWatch", "dWatch"],
          ["medianDelaySecondsToConfirmed", "dConfirmed"],
        ] as const) {
          const m = median(delays(key));
          const got = h[field];
          if (m === "not defined") expect(got).toBe("not defined");
          else expect(got).toMatchObject({ value: m });
        }
      }),
      { numRuns: 150 },
    );
  });

  it("gives every numeric fact a unit, a non-empty source and a certainty", () => {
    fc.assert(
      fc.property(runArb, (run) => {
        const facts: ScoreboardFact[] = [];
        const walk = (v: unknown): void => {
          if (typeof v !== "object" || v === null) return;
          if ("unit" in v && "value" in v) facts.push(v as ScoreboardFact);
          for (const x of Object.values(v)) walk(x);
        };
        walk(sbOf(run).headline);
        expect(facts.length).toBeGreaterThan(0);
        for (const f of facts) {
          expect(f.unit.length).toBeGreaterThan(0);
          expect(f.sourceId.length).toBeGreaterThan(0);
          expect(["measured", "inferred"]).toContain(f.certainty);
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe("every figure of the Markdown is found in the JSON", () => {
  it("holds for generated runs", () => {
    fc.assert(
      fc.property(runArb, (run) => {
        const sb = sbOf(run);
        expect(figuresMissingFrom(renderMarkdown(sb), renderJson(sb))).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
