// TEST SUPPORT. A live state file built from a list of zone levels. The figures are invented. Never shipped.
import type { StateFile, StateLevel } from "@flatline/catalog-types";
import { App } from "../App.js";
import { render } from "@testing-library/react";
import type { FetchLike } from "../data/loaders.js";
import { fakeFetch } from "./theatre-harness.js";
import { testScoreboard } from "./test-scoreboard.js";

export const GENERATED_AT = "2026-12-03T10:00:00Z";
export const T = Date.parse(GENERATED_AT) / 1000;
const NAMES = ["Spain", "Portugal", "France", "Italy", "Greece", "Chile", "Cuba", "Kenya", "Peru"];
const CODES = ["ES", "PT", "FR", "IT", "GR", "CL", "CU", "KE", "PE"];

const fact = (value: number, unit = "share") => ({
  value,
  unit,
  sourceId: ["ripe-atlas"],
  observedAt: T - 300,
  retrievedAt: T,
  certainty: "inferred" as const,
});

export function stateWith(
  levels: readonly StateLevel[],
  kind: "electrical" | null = "electrical",
): StateFile {
  const zones: Record<string, unknown> = {};
  const grid: Record<string, unknown> = {};
  levels.forEach((level, i) => {
    const code = CODES[i % CODES.length] + (i >= CODES.length ? `-${i}` : "");
    const name = NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${i}` : "");
    const above = level === "watch" || level === "confirmed";
    zones[code] = {
      name,
      level,
      bin: T - 300,
      probability: level === "no_reading" ? null : fact(above ? 0.9 : 0.01, "probability"),
      kind:
        level === "confirmed" && kind !== null
          ? { value: kind, label: "power", statistic: 5, lowerThreshold: -4, upperThreshold: 4 }
          : null,
      darkShare: level === "no_reading" ? null : fact(above ? 0.4 : 0.02),
      darkShareInterval: null,
      since: above ? T - 3600 : null,
      recovering: false,
      supportingBlocks: [],
      missingWitnesses: ["sensor-community", "wspr"],
      note: null,
      line: `FL1 ${code.slice(0, 2)} 20261203T0955Z ${level === "confirmed" ? "CONFIRMED" : level === "watch" ? "WATCH" : "NONE"} P0.90 D0.40 I0.30-0.50 B2`,
      lineShort: null,
    };
    grid[code] =
      i === 0
        ? {
            operatorFeed: true,
            family: "grid",
            demand: fact(20000, "MW"),
            reference: fact(25000, "MW"),
            baseline: null,
            ratio: fact(0.8, "ratio"),
            series: [
              { t: T - 600, value: 21000 },
              { t: T - 300, value: null },
            ],
          }
        : {
            operatorFeed: false,
            note: "No grid operator publishes demand for this zone through a source we read.",
          };
  });
  const count = (l: StateLevel) => levels.filter((x) => x === l).length;
  return {
    reading: {
      generatedAt: GENERATED_AT,
      window: { start: T - 28800, end: T, binSeconds: 300 },
      staleAfterSeconds: 2700,
      zonesWatched: levels.length,
      zonesByLevel: { none: count("none"), watch: count("watch"), confirmed: count("confirmed") },
      zonesNoReading: count("no_reading"),
    },
    zones,
    grid,
    devices: {
      "ripe-atlas-probes": {
        label: "Internet probes",
        worldwide: { reported: fact(90, "count"), expected: fact(100, "count") },
        byZone: { ES: { reported: fact(9, "count"), expected: fact(10, "count") } },
        shareByZone: { ES: [1, 0.9] },
        note: null,
      },
      "sensor-community": {
        label: "Air sensors",
        worldwide: null,
        byZone: {},
        shareByZone: {},
        note: "Not in the live reading yet.",
      },
    },
    sources: {
      "ripe-atlas": {
        lastObservationAt: T - 300,
        answered: true,
        creditLine: "Data: RIPE Atlas (RIPE NCC)",
        note: null,
      },
      wspr: { lastObservationAt: null, answered: false, creditLine: "WSPR", note: null },
    },
  } as unknown as StateFile;
}

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

/** The App on a fetch that also serves `/api/v1/state.json` (or nothing, when `state` is null). */
export function liveFetch(state: StateFile | null): FetchLike {
  const base = fakeFetch();
  return (url) => {
    if (url === "/api/v1/state.json" && state !== null) return Promise.resolve(json(state));
    if (url === "/validation/scoreboard.json") return Promise.resolve(json(testScoreboard));
    return base(url);
  };
}

export function mountAt(path: string, state: StateFile | null): ReturnType<typeof render> {
  window.history.replaceState(null, "", path);
  return render(<App fetchImpl={liveFetch(state)} />);
}
