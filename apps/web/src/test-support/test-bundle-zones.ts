// TEST DATA. Hand-written ZoneResults of the Test_Bundle, one table per zone and one row per bin.
// Counted figures come from reference/iberia-witnesses.json: ES sensors 26 devices, 3 still
// reporting after the onset (silent share 0.885); WSPR ES 10 reporting before, 2 after; PT 3 of 3
// silent. A dark share for 3 devices uses the Jeffreys estimate (3 of 3 silent gives 0.875).
// The in-between values of the ramp are invented for the test and carry no claim.
import type { ZoneResult } from "@flatline/engine";
import {
  BINS,
  CREDIT_SENSOR,
  CREDIT_WSPR,
  fact,
  makeResult,
  ONSET_UTC,
} from "./test-bundle-facts.js";

type Lv = ZoneResult["level"];
const N: Lv = "none";
const W: Lv = "watch";
const C: Lv = "confirmed";

/** ES, level and probability by bin: none, then watch at 10:30, confirmed from 10:35. */
const ES_LEVEL: readonly Lv[] = [N, N, N, N, N, N, W, C, C, C, C, C];
const ES_P = [0.01, 0.01, 0.01, 0.01, 0.01, 0.02, 0.35, 0.93, 0.97, 0.98, 0.98, 0.97];
const ES_DARK = [0.02, 0.02, 0.02, 0.02, 0.02, 0.03, 0.4, 0.8, 0.885, 0.885, 0.88, 0.86];
/** PT, three radio receivers only: stays at watch, never confirmed (one block). */
const PT_LEVEL: readonly Lv[] = [N, N, N, N, N, N, N, W, W, W, W, W];
const PT_P = [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.1, 0.55, 0.6, 0.6, 0.62, 0.6];
const PT_DARK = [0.125, 0.125, 0.125, 0.125, 0.125, 0.125, 0.3, 0.6, 0.875, 0.875, 0.875, 0.875];

const ES_USED = ["citizen-sensors", "radio", "grid"];
const ES_CREDITS = [CREDIT_SENSOR, CREDIT_WSPR];

/** Share of silent devices of the two PT-side families, shown as a disagreement. */
const PT_DISAGREEMENT: ZoneResult["disagreements"] = [
  {
    families: ["citizen-sensors", "radio"],
    a: fact(0.2, "share", BINS[9] as number, "measured", ["sensor-community"]),
    b: fact(1, "share", BINS[9] as number, "measured", ["wspr"]),
  },
];

export function esResult(i: number, hindsight = false): ZoneResult {
  const confirmed = ES_LEVEL[i] === C;
  return makeResult({
    zone: "ES",
    bin: BINS[i] as number,
    level: ES_LEVEL[i] as Lv,
    p: ES_P[i] as number,
    dark: hindsight && i >= 7 ? (ES_DARK[i] as number) - 0.005 : (ES_DARK[i] as number),
    kind: ES_LEVEL[i] === N ? null : "electrical",
    // Kind_Label of an electrical zone: the one place the forbidden words may appear.
    kindLabel: ES_LEVEL[i] === N ? null : "Power outage",
    used: ES_USED,
    routes: "intact",
    hindsight,
    decidedAt: confirmed ? (BINS[8] as number) : null,
    openedAt: ES_LEVEL[i] === N ? null : (BINS[6] as number),
    credits: ES_CREDITS,
  });
}

export function ptResult(i: number, hindsight = false): ZoneResult {
  return makeResult({
    zone: "PT",
    bin: BINS[i] as number,
    level: PT_LEVEL[i] as Lv,
    p: PT_P[i] as number,
    dark: PT_DARK[i] as number,
    kind: PT_LEVEL[i] === N ? null : "undetermined",
    kindLabel: PT_LEVEL[i] === N ? null : "Disruption, cause undetermined",
    used: ["radio"],
    stale: ["citizen-sensors"],
    hindsight,
    openedAt: PT_LEVEL[i] === N ? null : (BINS[7] as number),
    disagreements: i === 9 ? PT_DISAGREEMENT : [],
    credits: [CREDIT_WSPR],
  });
}

/** FR: quiet. The last three bins are provisional (inside the late window). */
export function frResult(i: number, hindsight = false): ZoneResult {
  return makeResult({
    zone: "FR",
    bin: BINS[i] as number,
    level: N,
    p: 0.02,
    dark: 0.17,
    kind: null,
    kindLabel: null,
    used: ["radio"],
    provisional: !hindsight && i >= 9,
    hindsight,
    credits: [CREDIT_WSPR],
  });
}

/** XZ: a code that the country shapes file does not hold. Quiet, with one witness. */
export function xzResult(i: number, hindsight = false): ZoneResult {
  return makeResult({
    zone: "XZ",
    bin: BINS[i] as number,
    level: N,
    p: 0.01,
    dark: 0.05,
    kind: null,
    kindLabel: null,
    used: ["citizen-sensors"],
    hindsight,
    credits: [CREDIT_SENSOR],
  });
}

/** ES-CN: Hatched_Zone with the note "No witnesses here". */
export function esCnResult(i: number, hindsight = false): ZoneResult {
  return makeResult({
    zone: "ES-CN",
    bin: BINS[i] as number,
    level: N,
    p: 0,
    dark: 0,
    kind: null,
    kindLabel: null,
    used: [],
    note: "No witnesses here",
    hindsight,
  });
}

/** ES-IB: Hatched_Zone with an empty `witnesses.used` and no note. */
export function esIbResult(i: number, hindsight = false): ZoneResult {
  return makeResult({
    zone: "ES-IB",
    bin: BINS[i] as number,
    level: N,
    p: 0,
    dark: 0,
    kind: null,
    kindLabel: null,
    used: [],
    stale: ["citizen-sensors"],
    hindsight,
  });
}

export const ZONE_ORDER = ["ES", "PT", "FR", "ES-CN", "ES-IB", "XZ"] as const;
export const RESULT_BUILDERS: Readonly<Record<string, (i: number, h?: boolean) => ZoneResult>> = {
  ES: esResult,
  PT: ptResult,
  FR: frResult,
  "ES-CN": esCnResult,
  "ES-IB": esIbResult,
  XZ: xzResult,
};

/** Unused guard so the onset constant stays tied to the bin table: the onset is in bin 6. */
export const ONSET_BIN_INDEX = BINS.findIndex((b) => ONSET_UTC >= b && ONSET_UTC < b + 300);
