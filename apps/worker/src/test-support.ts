// TEST SUPPORT. A fake origin, a fake assets binding and a generator of readings.
import fc from "fast-check";
import type { StateFile, StateLevel, StateZone } from "@flatline/catalog-types";
import type { Env, FetchImpl } from "./env.js";

export const ORIGIN = "https://origin.test";
export const GENERATED_AT = "2026-12-03T10:03:00Z";
export const GENERATED_EPOCH = Date.parse(GENERATED_AT) / 1000;

/** An origin that holds `files` by path, and records what was asked. */
export function fakeOrigin(
  files: Readonly<Record<string, string>>,
): FetchImpl & { asked: string[] } {
  const asked: string[] = [];
  const f = ((input: string): Promise<Response> => {
    asked.push(input);
    const path = input.replace(ORIGIN, "");
    const text = files[path];
    return Promise.resolve(
      text === undefined ? new Response("no", { status: 404 }) : new Response(text),
    );
  }) as FetchImpl & { asked: string[] };
  f.asked = asked;
  return f;
}

export const throwingOrigin: FetchImpl = () => Promise.reject(new Error("down"));

export function fakeEnv(
  site: Readonly<Record<string, unknown>> = {},
  origin: string = ORIGIN,
): Env {
  return {
    LIVE_ORIGIN: origin,
    ASSETS: {
      fetch: (req: Request) => {
        const body = site[new URL(req.url).pathname];
        return Promise.resolve(
          body === undefined
            ? new Response("<!doctype html>app", { status: 200 })
            : new Response(JSON.stringify(body)),
        );
      },
    },
  };
}

const word = fc.stringMatching(/^[A-Za-z0-9 ,.-]{1,30}$/);
const fact = (unit: "probability" | "share") =>
  fc.record({
    value: fc.double({ min: 0, max: 1, noNaN: true }),
    unit: fc.constant(unit),
    sourceId: fc.constant(["ripe-atlas"]),
    observedAt: fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
    retrievedAt: fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
    certainty: fc.constant("inferred" as const),
  });

const zone: fc.Arbitrary<StateZone> = fc.record({
  name: word,
  level: fc.constantFrom<StateLevel>("none", "watch", "confirmed", "no_reading"),
  bin: fc.integer({ min: 1_700_000_000, max: 1_900_000_000 }),
  probability: fc.option(fact("probability"), { nil: null }),
  kind: fc.constant(null),
  darkShare: fc.option(fact("share"), { nil: null }),
  darkShareInterval: fc.constant(null),
  since: fc.constant(null),
  recovering: fc.boolean(),
  supportingBlocks: fc.array(word, { maxLength: 3 }),
  missingWitnesses: fc.array(word, { maxLength: 3 }),
  note: fc.constant(null),
  line: fc.stringMatching(/^FL1\.[A-Z0-9 .=-]{10,70}$/),
  lineShort: fc.stringMatching(/^FL1\.[A-Z0-9 .=-]{10,40}$/),
});

export interface Reading {
  readonly state: StateFile;
  /** The files of the origin, by path. */
  readonly files: Record<string, string>;
}

export const readingArb: fc.Arbitrary<Reading> = fc
  .uniqueArray(fc.stringMatching(/^[A-Z]{2}$/), { minLength: 1, maxLength: 12 })
  .chain((codes) =>
    fc
      .array(zone, { minLength: codes.length, maxLength: codes.length })
      .map((zs) => ({ codes, zs })),
  )
  .map(({ codes, zs }) => {
    const zones = Object.fromEntries(codes.map((c, i) => [c, zs[i] as StateZone]));
    const state: StateFile = {
      reading: {
        generatedAt: GENERATED_AT,
        window: { start: 0, end: 300, binSeconds: 300 },
        staleAfterSeconds: 2700,
        zonesWatched: codes.length,
        zonesByLevel: { none: 0, watch: 0, confirmed: 0 },
        zonesNoReading: 0,
      },
      zones,
      grid: Object.fromEntries(
        codes.map((c) => [c, { operatorFeed: false as const, note: "none" }]),
      ),
      devices: {},
      sources: {},
    };
    const files: Record<string, string> = { "/api/v1/state.json": JSON.stringify(state) };
    for (const [c, z] of Object.entries(zones)) {
      files[`/api/v1/line/${c}.txt`] = `${z.line ?? ""}\n`;
      files[`/api/v1/line/${c}.short.txt`] = `${z.lineShort ?? ""}\n`;
    }
    return { state, files };
  });
