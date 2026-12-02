// CPU benchmark of one zone update (Requirement 1.6). Run it with `node scripts/validate/benchmark.ts`
// after `tsc -b packages/engine`. It times `updateZone` for the reference zone of `benchmark-zone.ts`
// (nine Families, radio with 5-minute slots, eight weeks of history) on consecutive bins, so each
// call also folds the oldest bin of the late window into its snapshot, as in steady state. The
// figure is a Node CPU proxy for the Cloudflare Worker budget and not a Worker measurement.
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { loadSettings, updateZone } from "@flatline/engine";
import type { ZoneEngineState } from "@flatline/engine";
import { BIN_SECONDS } from "@flatline/engine";
import { COUNTS, DESCRIPTORS, FIRST_BIN, ZONE, historyState, quietBin } from "./benchmark-zone.ts";

/** The budget of Requirement 1.6, in milliseconds of median time per zone update. */
export const LIMIT_MS = 5;
export const LABEL = "Node CPU proxy for the Cloudflare Worker budget, not a Worker measurement";

export interface BenchmarkResult {
  readonly label: typeof LABEL;
  readonly medianMs: number;
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly runs: number;
  readonly warmup: number;
  readonly limitMs: number;
  /** Strictly under the limit. */
  readonly passes: boolean;
  /** The Families that gave evidence in the last bin, to show the benchmark is not empty. */
  readonly familiesUsed: number;
  /** The engine exposes no operation counter, so there is none to report. */
  readonly operations: null;
  readonly node: string;
}

function quantile(sorted: readonly number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? Number.NaN;
}

/** Median of an even count is the mean of the two central values. */
function medianOf(sorted: readonly number[]): number {
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

export function benchmark(options: { runs?: number; warmup?: number } = {}): BenchmarkResult {
  const runs = options.runs ?? 1000;
  const warmup = options.warmup ?? 50;
  const loaded = loadSettings();
  if (!loaded.ok) throw new Error(`settings do not load: ${JSON.stringify(loaded.error)}`);
  let state: ZoneEngineState | null = historyState();
  const times: number[] = [];
  let used = 0;
  for (let i = 0; i < warmup + runs; i += 1) {
    const { observations, reports } = quietBin(i);
    const args = {
      zone: ZONE,
      descriptors: DESCRIPTORS,
      observations,
      reports,
      settings: loaded.value,
      counts: COUNTS,
      bin: FIRST_BIN + i * BIN_SECONDS,
      retrievedAt: FIRST_BIN,
      prior: state,
    };
    const t0 = performance.now();
    const r = updateZone(args);
    const elapsed = performance.now() - t0;
    if (!r.ok) throw new Error(`update ${i} failed: ${JSON.stringify(r.error)}`);
    state = r.value.state;
    used = r.value.result.witnesses.used.length;
    if (i >= warmup) times.push(elapsed);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const medianMs = medianOf(sorted);
  return {
    label: LABEL,
    medianMs,
    p95Ms: quantile(sorted, 0.95),
    maxMs: sorted[sorted.length - 1] ?? Number.NaN,
    runs,
    warmup,
    limitMs: LIMIT_MS,
    passes: medianMs < LIMIT_MS,
    familiesUsed: used,
    operations: null,
    node: process.version,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = benchmark();
  process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
  process.exitCode = r.passes ? 0 : 1;
}
