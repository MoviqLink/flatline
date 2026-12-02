// Reductions of witness data to the five-minute bins of one detector window.
// Pure: no file, no clock. The window holds 96 bins that start on a multiple of 300 seconds,
// because the engine scores aligned bins; it starts at or just before `onset - 5 h`, so it covers
// the same eight hours as the reference window to within one bin (under five minutes at the end).

export const BIN_SECONDS = 300;
export const WINDOW_BINS = 96;
const DAY = 86_400;

/** First bin of a window: the aligned start at or before `onset - 5 h - week * 7 days`. */
export function windowStart(onset: number, week: number): number {
  const raw = onset - 5 * 3600 - week * 7 * DAY;
  return raw - (((raw % BIN_SECONDS) + BIN_SECONDS) % BIN_SECONDS);
}

export interface TimedValue {
  readonly t: number;
  readonly v: number | null;
}

function indexOf(start: number, t: number): number {
  const i = Math.floor((t - start) / BIN_SECONDS);
  return i >= 0 && i < WINDOW_BINS ? i : -1;
}

/**
 * One value per bin: the mean of the published points inside it, `null` when there is none. A
 * missing value is never zero, and a coarse series leaves the bins between its points empty.
 */
export function levelBins(points: readonly TimedValue[], start: number): (number | null)[] {
  const sum = new Array<number>(WINDOW_BINS).fill(0);
  const count = new Array<number>(WINDOW_BINS).fill(0);
  for (const p of points) {
    if (p.v === null || !Number.isFinite(p.v)) continue;
    const i = indexOf(start, p.t);
    if (i < 0) continue;
    sum[i] = (sum[i] ?? 0) + p.v;
    count[i] = (count[i] ?? 0) + 1;
  }
  return sum.map((s, i) => ((count[i] ?? 0) === 0 ? null : s / (count[i] ?? 1)));
}

function medianOf(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

const PRE_GAP = 1800;
const MIN_PRE_POINTS = 3;

/**
 * Routing ratio of each bin, from data up to that bin only: the lowest published value of the
 * last half hour over the median of the values before that half hour. It is the reference
 * `min(post) / median(pre)` with the onset replaced by "half an hour ago", since the detector
 * does not know the onset. `null` while fewer than three earlier points exist or nothing was
 * published in the last half hour.
 */
export function routesRatios(points: readonly TimedValue[], start: number): (number | null)[] {
  const published = points
    .filter(
      (p): p is { t: number; v: number } => p.v !== null && p.v !== -1 && Number.isFinite(p.v),
    )
    .sort((a, b) => a.t - b.t);
  const out: (number | null)[] = [];
  for (let i = 0; i < WINDOW_BINS; i += 1) {
    const end = start + (i + 1) * BIN_SECONDS;
    const pre = published.filter((p) => p.t < end - PRE_GAP - BIN_SECONDS).map((p) => p.v);
    const recent = published.filter((p) => p.t >= end - PRE_GAP - BIN_SECONDS && p.t < end);
    const base = pre.length >= MIN_PRE_POINTS ? medianOf(pre) : 0;
    if (recent.length === 0 || !(base > 0)) out.push(null);
    else out.push(Math.min(...recent.map((p) => p.v)) / base);
  }
  return out;
}

export interface AtlasEvent {
  readonly t: number;
  readonly deviceId: string;
  readonly kind: "up" | "down";
}

/**
 * RIPE Atlas: the ids of the expected probes that are silent in each bin. A probe is silent when
 * it disconnected inside the bin or is still disconnected at its start, so a probe that
 * disconnects several times is one silent probe. The archive says which probes are Connected now,
 * not which were up then, so a probe that dropped and stayed down is not in the Connected count;
 * the caller takes the larger of that count and the most silent probes seen in one bin.
 */
export function atlasSilent(events: readonly AtlasEvent[], start: number): string[][] {
  const ordered = [...events].sort((a, b) => a.t - b.t);
  const down = new Set<string>();
  let next = 0;
  while (next < ordered.length && (ordered[next]?.t ?? Infinity) < start) {
    const e = ordered[next] as AtlasEvent;
    if (e.kind === "down") down.add(e.deviceId);
    else down.delete(e.deviceId);
    next += 1;
  }
  const bins: string[][] = [];
  for (let i = 0; i < WINDOW_BINS; i += 1) {
    const end = start + (i + 1) * BIN_SECONDS;
    const silent = new Set(down);
    while (next < ordered.length && (ordered[next]?.t ?? Infinity) < end) {
      const e = ordered[next] as AtlasEvent;
      if (e.kind === "down") {
        down.add(e.deviceId);
        silent.add(e.deviceId);
      } else down.delete(e.deviceId);
      next += 1;
    }
    bins.push([...silent].sort());
  }
  return bins;
}
