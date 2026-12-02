import type { ZoneResult } from "@flatline/engine";
import { encodeLine } from "../encode-line.js";
import type { Origin } from "../lookup.js";
import { BIN_1020, BIN_1035, fact, makeResult } from "./zone-result-fixture.js";

export const utf8 = (s: string): number => new TextEncoder().encode(s).length;

/** Bytes of a field list by hand: the sum of the segments plus one space between fields. */
export const bytes = (segments: readonly string[]): number =>
  segments.reduce((n, s) => n + utf8(s), 0) + segments.length - 1;

export const T1035 = "20250428T1035Z";
export const T1235 = "20250428T1235Z";
export const T1020 = "20250428T1020Z";
export const BIN_1235 = BIN_1035 + 2 * 3600;

export const closedEpisode = { open: false, openedAt: null, recovering: false } as const;

export const interval = (
  lower: number | null,
  upper: number,
): ZoneResult["fusedDarkShareInterval"] => ({
  lower: lower === null ? null : fact(lower),
  upper: fact(upper),
  intervalWidened: false,
  fullRangeNoBetaFit: false,
});

/** Encode and return the line, failing the test when the encoder gives a reason. */
export function enc(r: ZoneResult, size: "long" | "short", origin: Origin = "live"): string {
  const e = encodeLine(r, size, { origin });
  if (!e.ok) throw new Error(`encode failed: ${e.reason}`);
  return e.line;
}

/** The result of design example L2: two hours later, recovering, dark share 0.07 (0.04 to 0.10). */
export const recovering = (over: Partial<ZoneResult> = {}): ZoneResult =>
  makeResult({
    bin: BIN_1235,
    pOutage: fact(0.64, "probability"),
    episode: { open: true, openedAt: BIN_1020, recovering: true },
    fusedDarkShare: fact(0.07),
    fusedDarkShareInterval: interval(0.04, 0.1),
    ...over,
  });
