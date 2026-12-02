// Shared helpers of the acceptance gate: reading the reference JSON loosely, and turning what the
// wiring loaded into one comparison result. Imports neither the adapters nor the engine.
import { adapterError, judge, notRun } from "./compare.ts";
import type { ComparisonResult, Tolerance } from "./compare.ts";
import type { Loaded } from "./wiring.ts";

export type Json = Record<string, unknown>;

export function obj(x: unknown): Json {
  return typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Json) : {};
}
export function arr(x: unknown): unknown[] {
  return Array.isArray(x) ? x : [];
}
export function str(x: unknown): string {
  return typeof x === "string" ? x : "";
}
export function num(x: unknown): number | null {
  return typeof x === "number" ? x : null;
}

/** Leaves that are ratios or shares (Requirement 10.4); every other figure is exact (10.3). */
const RATIO_LEAVES: ReadonlySet<string> = new Set([
  "peakShare",
  "silentShare",
  "minOverNormal",
  "v4Prefixes",
  "originNetworks",
  "p50",
  "p90",
  "p99",
  "max",
]);

/** The tolerance of a path: by its last segment, or `ratio_0.02` below an observatory ratio map. */
export function toleranceOf(path: string): Tolerance {
  if (path.includes(".observatoryMinOverNormal.") || path.includes(".observatoryNormalWeeks.")) {
    return "ratio_0.02";
  }
  const last = path.slice(path.lastIndexOf(".") + 1);
  return RATIO_LEAVES.has(last) ? "ratio_0.02" : "exact";
}

/** One result from one loaded fixture: compared, "not run" (files named) or an adapter error. */
export function resultOf<T>(
  path: string,
  expected: unknown,
  loaded: Loaded<T>,
  pick: (value: T) => unknown,
  tolerance: Tolerance = toleranceOf(path),
): ComparisonResult {
  switch (loaded.kind) {
    case "ok":
      return judge(path, expected, pick(loaded.value), tolerance);
    case "not_run":
      return notRun(path, expected, tolerance, loaded.files);
    case "adapter_error":
      return adapterError(path, expected, tolerance, loaded.file, loaded.message);
  }
}

/** The first loaded fixture that is not ok, adapter errors before absent files. */
export function firstBlocked<T>(loaded: readonly Loaded<T>[]): Loaded<never> | null {
  const error = loaded.find((l) => l.kind === "adapter_error");
  if (error !== undefined) return error as Loaded<never>;
  const missing = loaded.filter((l) => l.kind === "not_run");
  if (missing.length === 0) return null;
  const files = missing.flatMap((l) => (l.kind === "not_run" ? l.files : []));
  return { kind: "not_run", files };
}

/** The files named by the "not run" results, once each, sorted. */
export function notRunFiles(results: readonly ComparisonResult[]): string[] {
  const files = new Set<string>();
  for (const r of results) {
    if (r.status !== "not_run" || r.detail === undefined) continue;
    for (const f of r.detail.split(", ")) files.add(f);
  }
  return [...files].sort();
}
