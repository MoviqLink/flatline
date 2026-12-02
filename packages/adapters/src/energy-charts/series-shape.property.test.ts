import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseDemand } from "../ree/adapter.js";
import {
  demandPayloadArb,
  frequencyPayloadArb,
  publicPowerPayloadArb,
} from "../test-support/level.generators.js";
import type { AdapterResult, IrregularSeries, LevelSeries, LevelWitness } from "../types.js";
import { parseFrequency, parsePublicPower } from "./adapter.js";

const RUNS = { numRuns: 100 };

interface Flat {
  times: number[];
  values: (number | null)[];
}

/** Times and values of a series, whichever representation it uses. */
function flatten(series: LevelSeries | IrregularSeries): Flat {
  if (series.kind === "regular") {
    return {
      times: series.values.map((_, i) => series.from + i * series.step),
      values: [...series.values],
    };
  }
  return { times: series.points.map((p) => p.t), values: series.points.map((p) => p.value) };
}

function seriesOf(result: AdapterResult<LevelWitness>): Flat[] {
  if (!result.ok) throw new Error(`unexpected failure: ${result.error.message}`);
  return result.witness.series.map(flatten);
}

interface Case {
  name: string;
  arb: fc.Arbitrary<{ payload: unknown; expected: Flat[] }>;
  parse: (payload: unknown) => AdapterResult<LevelWitness>;
}

const cases: Case[] = [
  {
    name: "parsePublicPower",
    arb: publicPowerPayloadArb.map((p) => ({
      payload: p,
      expected: p.production_types.map((e) => ({ times: p.unix_seconds, values: e.data })),
    })),
    parse: (p) => parsePublicPower(p, "ES"),
  },
  {
    name: "parseFrequency",
    arb: frequencyPayloadArb.map((p) => ({
      payload: p,
      expected: [{ times: p.unix_seconds, values: p.data }],
    })),
    parse: (p) => parseFrequency(p, "ES"),
  },
  {
    name: "parseDemand",
    arb: demandPayloadArb.map((p) => {
      const rows = p.values as Record<string, unknown>[];
      const times = rows.map((r) => r["timestamp"] as number);
      return {
        payload: p,
        expected: (["real", "forecast", "scheduled"] as const).map((signal) => ({
          times,
          values: rows.map((r) => (r[signal] as number | undefined) ?? null),
        })),
      };
    }),
    parse: (p) => parseDemand(p, "ES"),
  },
];

describe("Property 3: level series shape preservation", () => {
  // Feature: field-witnesses, Property 3: Level series shape preservation
  // **Validates: Requirements 8.4, 8.5, 9.1, 9.4, 9.5, 9.6, 12.3**
  it.each(cases)("$name keeps length, time order and null positions", ({ arb, parse }) => {
    fc.assert(
      fc.property(arb, ({ payload, expected }) => {
        const out = seriesOf(parse(payload));
        expect(out.length).toBe(expected.length);
        out.forEach((s, i) => {
          const e = expected[i] as Flat;
          expect(s.times).toEqual(e.times);
          expect(s.values).toEqual(e.values);
        });
      }),
      RUNS,
    );
  });
});
