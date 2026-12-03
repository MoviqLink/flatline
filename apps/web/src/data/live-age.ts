import { STATE_STALE_SECONDS } from "@flatline/catalog-types";

/**
 * What a live loader gives: the value and its age, or why there is none. "stale" still carries the
 * value, so that it can be shown as stale and never as current.
 */
export type LoadLiveResult<T> =
  | { readonly ok: true; readonly value: T; readonly ageSeconds: number }
  | {
      readonly ok: false;
      readonly status: "absent" | "invalid" | "unreachable";
      readonly reason: string;
    }
  | {
      readonly ok: false;
      readonly status: "stale";
      readonly reason: string;
      readonly value: T;
      readonly ageSeconds: number;
    };

type Loaded<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly status: "missing" | "invalid" | "unreachable";
      readonly reason: string;
    };

/** Age of a loaded reading at `now` (UTC epoch seconds): current up to 45 minutes, stale after. */
export function aged<T>(
  r: Loaded<T>,
  generatedAt: (v: T) => string,
  now: number,
): LoadLiveResult<T> {
  if (!r.ok) {
    return { ok: false, status: r.status === "missing" ? "absent" : r.status, reason: r.reason };
  }
  const ageSeconds = now - Date.parse(generatedAt(r.value)) / 1000;
  if (!(ageSeconds <= STATE_STALE_SECONDS)) {
    return {
      ok: false,
      status: "stale",
      reason: "The reading is older than 45 minutes.",
      value: r.value,
      ageSeconds,
    };
  }
  return { ok: true, value: r.value, ageSeconds };
}
