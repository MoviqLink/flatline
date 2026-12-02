import type {
  AdapterErrorCode,
  AdapterFailure,
  AdapterSuccess,
  DeviceWitness,
  LevelWitness,
  SkipReason,
  SkipReport,
} from "./types.js";

/**
 * Counts items an adapter reads. Every item is either kept or skipped under a
 * named reason, so `read = kept + skipped` holds by construction.
 */
export interface SkipCounter {
  /** Record one item that was kept. */
  keep(): void;
  /** Record one item that was dropped, with the reason it was dropped. */
  skip(reason: SkipReason): void;
  /** Snapshot of the counts so far. */
  report(): SkipReport;
}

export function createSkipCounter(): SkipCounter {
  let kept = 0;
  const reasons = new Map<SkipReason, number>();
  return {
    keep() {
      kept += 1;
    },
    skip(reason) {
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    },
    report() {
      let skipped = 0;
      for (const n of reasons.values()) skipped += n;
      return {
        read: kept + skipped,
        kept,
        skipped,
        byReason: Object.fromEntries(reasons),
      };
    },
  };
}

export function success<W extends DeviceWitness | LevelWitness>(
  witness: W,
  skipReport: SkipReport,
): AdapterSuccess<W> {
  return { ok: true, witness, skipReport };
}

export function failure(code: AdapterErrorCode, message: string): AdapterFailure {
  return { ok: false, error: { code, message } };
}

export const malformed = (message: string): AdapterFailure => failure("malformed", message);
export const unexpectedShape = (message: string): AdapterFailure =>
  failure("unexpected_shape", message);
export const sourceError = (message: string): AdapterFailure => failure("source_error", message);

export type InputValue = { ok: true; value: unknown } | AdapterFailure;

/**
 * Accepts parsed JSON or the text of a payload. Text is parsed inside
 * try/catch; any exception gives a `malformed` failure. Other values pass
 * through unchanged. Never throws.
 */
export function readInput(input: unknown): InputValue {
  if (typeof input !== "string") return { ok: true, value: input };
  try {
    return { ok: true, value: JSON.parse(input) as unknown };
  } catch {
    return malformed("Input text is not valid JSON.");
  }
}
