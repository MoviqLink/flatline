// Comparison rules, outcomes and exit codes of the acceptance gate (Requirement 10.3 to 10.8, 10.12).
// Pure: no file system, no clock.

export type Tolerance = "exact" | "ratio_0.02";
export type Status = "pass" | "fail" | "not_run" | "adapter_error";

/** The ratio tolerance of Requirement 10.4. */
export const RATIO_TOLERANCE = 0.02;
/** Guards the float noise of a difference such as 0.5 - 0.48; far below the precision of the files. */
const EPSILON = 1e-9;
/** Counts, times and values in seconds, hertz and megawatts are compared at this many decimals. */
const EXACT_DECIMALS = 6;

export interface ComparisonResult {
  readonly path: string;
  readonly expected: unknown;
  readonly computed: unknown;
  readonly status: Status;
  readonly tolerance: Tolerance;
  /** The absent files of a "not_run", or the message of an "adapter_error". */
  readonly detail?: string;
}

function isNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

function rounded(x: number): number {
  const f = 10 ** EXACT_DECIMALS;
  return Math.round(x * f) / f;
}

/**
 * `exact`: equal after rounding to six decimals (the files print at most three), strings and
 * booleans equal, `null` equal to `null` only, lists equal element by element in order.
 * `ratio_0.02`: both numbers within 0.02 of each other, or both `null`.
 * A value that was not computed (`undefined`) never equals anything.
 */
export function compareValues(expected: unknown, computed: unknown, tolerance: Tolerance): boolean {
  if (computed === undefined || expected === undefined) return false;
  if (Array.isArray(expected) || Array.isArray(computed)) {
    if (!Array.isArray(expected) || !Array.isArray(computed)) return false;
    if (expected.length !== computed.length) return false;
    return expected.every((item, i) => compareValues(item, computed[i], "exact"));
  }
  if (expected === null || computed === null) return expected === computed;
  if (isNumber(expected) && isNumber(computed)) {
    if (tolerance === "ratio_0.02")
      return Math.abs(expected - computed) <= RATIO_TOLERANCE + EPSILON;
    return rounded(expected) === rounded(computed);
  }
  return expected === computed;
}

export function judge(
  path: string,
  expected: unknown,
  computed: unknown,
  tolerance: Tolerance,
): ComparisonResult {
  const status = compareValues(expected, computed, tolerance) ? "pass" : "fail";
  return {
    path,
    expected,
    computed: computed === undefined ? "not computed" : computed,
    status,
    tolerance,
  };
}

/** A comparison that could not be attempted because a file is absent. Never counted as passed. */
export function notRun(
  path: string,
  expected: unknown,
  tolerance: Tolerance,
  files: readonly string[],
): ComparisonResult {
  return { path, expected, computed: null, status: "not_run", tolerance, detail: files.join(", ") };
}

/** The adapter could not read a file that is present. Apart from "not_run" and from a mismatch. */
export function adapterError(
  path: string,
  expected: unknown,
  tolerance: Tolerance,
  file: string,
  message: string,
): ComparisonResult {
  return {
    path,
    expected,
    computed: null,
    status: "adapter_error",
    tolerance,
    detail: `${file}: ${message}`,
  };
}

export type GateResult = "pass" | "fail" | "partial";

export interface GateOutcome {
  readonly result: GateResult;
  /** 0 pass or partial, 1 mismatch or a committed file absent, 2 adapter error or structural failure. */
  readonly exitCode: 0 | 1 | 2;
  readonly counts: Readonly<Record<Status, number>>;
}

export interface OutcomeFlags {
  /** Committed files that are absent and are not covered by "not run" (Requirement 31.9). */
  readonly requiredMissing: readonly string[];
  /** A failure before any comparison could run, or a crash. */
  readonly structural: readonly string[];
}

/**
 * Exit 2 for an adapter error or a structural failure, else exit 1 for a mismatch or a committed
 * earlier-week RIPE Atlas file that is absent, else exit 0. A "not run" alone gives "partial" and
 * exit 0; it never hides a mismatch.
 */
export function outcomeOf(results: readonly ComparisonResult[], flags: OutcomeFlags): GateOutcome {
  const counts: Record<Status, number> = { pass: 0, fail: 0, not_run: 0, adapter_error: 0 };
  for (const r of results) counts[r.status] += 1;
  let exitCode: 0 | 1 | 2 = 0;
  if (flags.structural.length > 0 || counts.adapter_error > 0) exitCode = 2;
  else if (counts.fail > 0 || flags.requiredMissing.length > 0) exitCode = 1;
  const result: GateResult = exitCode !== 0 ? "fail" : counts.not_run > 0 ? "partial" : "pass";
  return { result, exitCode, counts };
}
