import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { readScoreboardFile } from "./scoreboard";

const certainty = fc.constantFrom("official", "measured", "inferred", "reference");
const fact = fc.record({
  value: fc.double({ noNaN: true, noDefaultInfinity: true }),
  unit: fc.string(),
  sourceId: fc.array(fc.string()),
  observedAt: fc.integer({ min: 1 }),
  retrievedAt: fc.integer({ min: 1 }),
  certainty,
});
const group = fc.record({
  rate: fact,
  upperLimit95: fact,
  alarms: fact,
  zoneHours: fact,
  isUpperBound: fc.boolean(),
  boundedNotVerified: fc.boolean(),
});
const engineFile = fc.record({
  headline: fc.record({
    eventsTotal: fact,
    falseAlarmsWatch: group,
    falseAlarmsConfirmed: group,
    falseAlarmsConfirmedTwoOrMoreBlocks: group,
  }),
  detector: fc.record({
    detector: fc.record({
      events: fc.array(fc.record({ event: fc.string(), zones: fc.array(fc.object()) })),
      accounting: fc.record({ measurement: fc.object() }),
    }),
    ablation: fc.array(fc.record({ pieceRemoved: fc.string() })),
  }),
  creditLines: fc.array(fc.string()),
});

describe("readScoreboardFile, engine shape", () => {
  it("accepts any finite figures and keeps every certainty", () => {
    fc.assert(
      fc.property(engineFile, (f) => {
        const r = readScoreboardFile(f);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.headline["eventsTotal"]).toEqual(f.headline.eventsTotal);
        for (const k of ["falseAlarmsWatch", "falseAlarmsConfirmed"] as const) {
          const g = r.value.headline[k] as typeof f.headline.falseAlarmsWatch;
          expect(g.rate.certainty).toBe(f.headline[k].rate.certainty);
          expect(g.upperLimit95.certainty).toBe(f.headline[k].upperLimit95.certainty);
          expect(g.alarms.certainty).toBe(f.headline[k].alarms.certainty);
          expect(g.zoneHours.certainty).toBe(f.headline[k].zoneHours.certainty);
        }
        expect(r.value.detection.rows).toHaveLength(f.detector.detector.events.length);
      }),
    );
  });

  it("rejects a group whose field is broken, with that path", () => {
    fc.assert(
      fc.property(
        engineFile,
        fc.constantFrom(
          "rate",
          "upperLimit95",
          "alarms",
          "zoneHours",
          "isUpperBound",
          "boundedNotVerified",
        ),
        (f, key) => {
          const bad = {
            ...f,
            headline: {
              ...f.headline,
              falseAlarmsConfirmed: { ...f.headline.falseAlarmsConfirmed, [key]: "x" },
            },
          };
          expect(readScoreboardFile(bad)).toEqual({
            ok: false,
            path: `headline.falseAlarmsConfirmed.${key}`,
          });
        },
      ),
    );
  });
});
