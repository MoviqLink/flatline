import type { TerritoryNode } from "./territory-types.js";

export interface SignalLoss {
  from: number;
  until: number | null;
}

export function recordedLosses(node: TerritoryNode): SignalLoss[] {
  const ranges = node.observations
    .flatMap((s) => s.archiveWindows ?? (s.archiveWindow ? [s.archiveWindow] : []))
    .sort((a, b) => a.startAt - b.startAt);
  const coverage: { startAt: number; endAt: number }[] = [];
  for (const range of ranges) {
    const last = coverage.at(-1);
    if (last && range.startAt <= last.endAt) last.endAt = Math.max(last.endAt, range.endAt);
    else coverage.push({ ...range });
  }
  const windows = new Map<number, Map<number, Set<number>>>();
  for (const sample of node.observations) {
    if (sample.timePrecision === "day") continue;
    const value = sample.metrics["atlasConnected"];
    const up = value === 1 || sample.metrics["connectionEvents"] === 1;
    const down = value === 0 || sample.metrics["disconnectionEvents"] === 1;
    if (!up && !down) continue;
    const observed = sample.observedAt;
    const range = coverage.find((w) => w.startAt <= observed && observed < w.endAt);
    const key = range?.startAt ?? -observed - 1;
    const events = windows.get(key) ?? new Map<number, Set<number>>();
    const states = events.get(observed) ?? new Set<number>();
    if (up) states.add(1);
    if (down) states.add(0);
    events.set(observed, states);
    windows.set(key, events);
  }
  const losses: SignalLoss[] = [];
  for (const events of windows.values()) {
    let pending: SignalLoss | null = null;
    for (const [at, states] of [...events].sort(([a], [b]) => a - b)) {
      if (states.size !== 1) {
        pending = null;
        continue;
      }
      if (states.has(0) && !pending) {
        pending = { from: at, until: null };
        losses.push(pending);
      }
      if (states.has(1) && pending) {
        pending.until = at;
        pending = null;
      }
    }
  }
  return losses.sort((a, b) => b.from - a.from);
}
