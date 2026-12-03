import type { ReplayBundle } from "@flatline/catalog-types";
import { makeResult } from "./zone-result.ts";

/** Three bins, five minutes apart. */
export const BIN_A = 1_745_836_800;
export const BIN_B = BIN_A + 300;
export const BIN_C = BIN_A + 600;

/** Credit line of the hand-made bundle. It is test data, not a line from docs/SOURCES.md. */
export const BUNDLE_CREDIT = "Test credit line";

/**
 * A small hand-made replay bundle that passes `validateReplayBundle`. Zone ES has a result at A
 * (level none, no episode) and at B (confirmed, open). Zone PT has one at C only. The hindsight
 * results differ on purpose, so a test sees at once if they are read.
 */
export function makeBundle(kind: "recorded" | "simulation" = "recorded"): ReplayBundle {
  const quiet = {
    level: "none",
    kind: null,
    episode: { open: false, openedAt: null, recovering: false },
  } as const;
  const hind = makeResult(BIN_B, { hindsight: true, level: "none", kind: null });
  return {
    id: "hand-made",
    kind,
    name: "Hand-made test bundle",
    zones: ["ES", "PT"],
    zoneTimeZones: { ES: "Europe/Madrid", PT: "Europe/Lisbon" },
    timeZone: "Europe/Madrid",
    bins: [BIN_A, BIN_B, BIN_C],
    results: {
      ES: { [BIN_A]: makeResult(BIN_A, quiet), [BIN_B]: makeResult(BIN_B) },
      PT: { [BIN_C]: makeResult(BIN_C, { zone: "PT" }) },
    },
    hindsight: { ES: { [BIN_B]: hind } },
    series: {},
    beaconCells: {},
    familyCounts: {},
    creditLines: [BUNDLE_CREDIT],
    verifiedAccount: {
      verdict: "no-precise-source",
      sourceGrade: null,
      sourceUrl: null,
      quote: null,
      localTime: null,
      verifiedOnsetUtc: null,
      assumedOnsetUtc: "2025-04-28T10:33:00Z",
    },
    missingWitnesses: [],
  };
}
