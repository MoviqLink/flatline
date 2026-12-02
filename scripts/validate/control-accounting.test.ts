import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import type { Kind } from "@flatline/engine";
import { buildWindowLists, windowListProblems, windowGroup } from "./calibration.ts";
import type { WindowWeek } from "./calibration.ts";
import { accountControls, rateFigure, strata } from "./control-accounting.ts";
import type { ControlWindow } from "./control-accounting.ts";

type Ep = ControlWindow["episodes"][number];
const watchOnly: Ep = { confirmed: false, kind: null, blocks: [], firstConfirmedBin: null };
const confirmed = (kind: Kind, bin = 1000): Ep => ({
  confirmed: true,
  kind,
  blocks: ["atlas", "ioda"],
  firstConfirmedBin: bin,
});

function win(
  week: WindowWeek,
  zone: string,
  blocksWithData: number,
  episodes: Ep[] = [],
  more: Partial<ControlWindow> = {},
): ControlWindow {
  return {
    event: "iberia",
    week,
    zone,
    affectedInEvent: false,
    blocksWithData,
    gridWitness: false,
    baselineKind: "same_day",
    episodes,
    ...more,
  };
}

/** A control set with a known count: 10 windows of 8 hours in the measurement group. */
const known: ControlWindow[] = [
  win(0, "FR", 2),
  win(0, "DE", 2, [watchOnly]),
  win(0, "IT", 2, [confirmed("undetermined")]),
  win(0, "SE", 3, [confirmed("electrical"), watchOnly]),
  win(1, "FR", 2, [confirmed("internet_disruption")], { affectedInEvent: false }),
  win(1, "ES", 2, [watchOnly], { affectedInEvent: true }),
  win(1, "PT", 1, [], { gridWitness: true, affectedInEvent: true }),
  win(1, "NL", 2),
  win(1, "BE", 2),
  win(1, "AT", 2),
  // calibration windows: listed, never counted
  win(2, "FR", 2, [confirmed("undetermined")]),
  win(3, "FR", 2),
];

describe("control accounting on a hand-built set", () => {
  const a = accountControls(known);

  it("counts zone-hours by the number of Blocks and the grid witnesses apart", () => {
    expect(a.measurement).toStrictEqual({
      total: 80,
      zero: 0,
      one: 8,
      two: 64,
      threeOrMore: 8,
      withGridWitness: 8,
    });
    expect(a.eventWindowControls.total).toBe(32);
    expect(a.earlierWeek1.total).toBe(48);
    expect(a.earlierWeeks2and3.total).toBe(16);
  });

  it("counts false alarms by level: a confirmed episode is also a watch", () => {
    // watch episodes: DE 1, IT 1, SE 2, FR 1, ES 1 = 6; confirmed: IT, SE, FR = 3
    expect(a.falseAlarms.watch.alarms).toBe(6);
    expect(a.falseAlarms.confirmed.alarms).toBe(3);
    expect(a.falseAlarms.watch.zoneHours).toBe(80);
  });

  it("counts confirmed by kind and reports the false blackout alarms", () => {
    expect(a.falseAlarms.confirmedByKind.undetermined.alarms).toBe(1);
    expect(a.falseAlarms.confirmedByKind.electrical.alarms).toBe(1);
    expect(a.falseAlarms.confirmedByKind.internet_disruption.alarms).toBe(1);
    expect(a.falseAlarms.falseBlackoutAlarms).toBe(1);
  });

  it("uses only the zone-windows with two or more Blocks as the second denominator", () => {
    expect(a.falseAlarms.confirmedTwoOrMoreBlocks.zoneHours).toBe(72);
    expect(a.falseAlarms.confirmedTwoOrMoreBlocks.alarms).toBe(3);
  });

  it("counts the alarms of affected zones in week 1 apart and inside the totals", () => {
    expect(a.falseAlarms.inAffectedZones).toStrictEqual({ watch: 1, confirmed: 0 });
  });

  it("lists every confirmed of both groups, with the note that nobody looked it up", () => {
    expect(a.confirmedList).toHaveLength(4);
    expect(a.confirmedList.filter((c) => c.group === "calibration")).toHaveLength(1);
    expect(a.confirmedListNote).toMatch(/Nobody looked up/);
    expect(a.confirmedListNote).toMatch(/real disruption/);
  });
});

describe("the upper limit of a rate", () => {
  it("prints the exact 95 % limit 2.996 / N per 1,000 zone-hours when no alarm is seen", () => {
    const r = rateFigure(0, 16_592);
    expect(r.isUpperBound).toBe(true);
    expect(r.estimatePer1000).toBe(0);
    expect(r.upperLimitPer1000).toBeCloseTo((2.9957 / 16_592) * 1000, 4);
    expect(r.upperLimitPer1000).toBeGreaterThan(0);
  });

  it("uses the exact limit for 1 and 2 alarms: 4.744 and 6.296 over N", () => {
    expect(rateFigure(1, 1000).upperLimitPer1000).toBeCloseTo(4.7439, 3);
    expect(rateFigure(2, 1000).upperLimitPer1000).toBeCloseTo(6.2958, 3);
  });

  it("says bounded but not verified under 10,000 zone-hours and not at 10,000", () => {
    expect(rateFigure(0, 9_992).boundedNotVerified).toBe(true);
    expect(rateFigure(0, 10_000).boundedNotVerified).toBe(false);
  });

  it("is not run, and not zero, when there are no zone-hours", () => {
    const r = rateFigure(0, 0);
    expect(r.status).toBe("not run");
    expect(r.upperLimitPer1000).toBeNull();
  });
});

describe("a zone with one Block", () => {
  it("is flagged when its summary claims a confirmed", () => {
    const a = accountControls([win(0, "XX", 1, [confirmed("undetermined")])]);
    expect(a.inconsistent).toStrictEqual(["iberia/0/XX"]);
  });
});

describe("calibration and measurement windows", () => {
  const pairs = ["iberia", "chile"].flatMap((event) =>
    ([0, 1, 2, 3] as const).map((week) => ({ event, week })),
  );
  const rows = pairs.map((p) => ({ ...p, zones: 10, zoneHours: 80 }));

  it("are disjoint and cover every window", () => {
    const lists = buildWindowLists(rows);
    expect(windowListProblems(lists, pairs)).toStrictEqual([]);
    const keys = (l: typeof lists.calibration): string[] =>
      l.map((r) => `${r.event}/${String(r.week)}`);
    expect(
      keys(lists.calibration).filter((k) => keys(lists.measurement).includes(k)),
    ).toStrictEqual([]);
    expect(lists.calibration.every((r) => r.week === 2 || r.week === 3)).toBe(true);
    expect(lists.measurement.every((r) => r.week === 0 || r.week === 1)).toBe(true);
  });

  it("put the Event window and week 1 in measurement, weeks 2 and 3 in calibration", () => {
    expect([0, 1, 2, 3].map((w) => windowGroup(w as WindowWeek))).toStrictEqual([
      "measurement",
      "measurement",
      "calibration",
      "calibration",
    ]);
  });
});

const episode = fc.oneof(
  fc.constant(watchOnly),
  fc
    .constantFrom<Kind>("electrical", "internet_disruption", "undetermined")
    .map((k) => confirmed(k)),
);
const windowArb = fc.record({
  week: fc.constantFrom<WindowWeek>(0, 1, 2, 3),
  zone: fc.string({ minLength: 2, maxLength: 2 }),
  blocks: fc.integer({ min: 0, max: 4 }),
  gridWitness: fc.boolean(),
  episodes: fc.array(episode, { maxLength: 3 }),
});

describe("accounting properties", () => {
  const set = fc
    .array(windowArb, { maxLength: 40 })
    .map((ws) =>
      ws.map((w) => win(w.week, w.zone, w.blocks, w.episodes, { gridWitness: w.gridWitness })),
    );

  it("the zone-hour strata add up to the total", () => {
    // **Validates: Requirements 40.1, 40.2**
    fc.assert(
      fc.property(set, (ws) => {
        const s = strata(ws);
        expect(s.zero + s.one + s.two + s.threeOrMore).toBe(s.total);
        expect(s.withGridWitness).toBeLessThanOrEqual(s.total);
        const a = accountControls(ws);
        const m = a.measurement;
        expect(m.zero + m.one + m.two + m.threeOrMore).toBe(m.total);
        expect(a.eventWindowControls.total + a.earlierWeek1.total).toBe(m.total);
      }),
    );
  });

  it("every false alarm counted appears in the list of alerts", () => {
    // **Validates: Requirements 40.7, 26.6**
    fc.assert(
      fc.property(set, (ws) => {
        const a = accountControls(ws);
        const listed = a.confirmedList.filter((c) => c.group === "measurement");
        expect(listed).toHaveLength(a.falseAlarms.confirmed.alarms);
        const kinds = a.falseAlarms.confirmedByKind;
        expect(
          kinds.electrical.alarms + kinds.internet_disruption.alarms + kinds.undetermined.alarms,
        ).toBe(a.falseAlarms.confirmed.alarms);
        expect(a.confirmedList).toHaveLength(
          ws.reduce((n, w) => n + w.episodes.filter((e) => e.confirmed).length, 0),
        );
      }),
    );
  });
});
