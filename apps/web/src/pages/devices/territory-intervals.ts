import type { Position } from "./territory-layout.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

type Archived = { at: number; status: Presence; position?: Position };
type Bin = { events: number; last: Map<number, Archived>; windows: Set<string> };
const FIVE_MINUTES = 300;
export interface ConnectionFrame {
  readonly from: number;
  readonly until: number;
  readonly events: number;
  readonly positions: ReadonlyMap<number, Position>;
  readonly eventTimes: ReadonlyMap<number, number>;
  readonly states: ReadonlyMap<number, Presence>;
  readonly dropped: ReadonlySet<number>;
}

/** Each bin contains only explicit individual Atlas 7000 events from that complete five-minute interval. */
export function connectionFrames(
  nodes: readonly TerritoryNode[],
  cutoff: number | null,
): ConnectionFrame[] {
  if (cutoff === null) return [];
  const bins = new Map<number, Bin>();
  const archived = new Map<string, Map<number, Position>>();
  nodes.forEach((node, i) => {
    if (node.locationPrecision !== "published-probe" || node.sourceId !== "ripe-atlas") return;
    for (const obs of node.observations) {
      const expected = obs.status === "reporting" ? 1 : obs.status === "quiet" ? 0 : null;
      const ambiguous =
        obs.metrics["connectionEvents"] === 1 && obs.metrics["disconnectionEvents"] === 1;
      if (
        obs.timePrecision === "day" ||
        (!ambiguous && (expected === null || obs.metrics["atlasConnected"] !== expected))
      )
        continue;
      const status: Presence = ambiguous ? "unknown" : expected === 1 ? "reporting" : "quiet";
      const from = Math.floor(obs.observedAt / FIVE_MINUTES) * FIVE_MINUTES;
      const until = from + FIVE_MINUTES;
      const windows = obs.archiveWindows ?? (obs.archiveWindow ? [obs.archiveWindow] : []);
      const complete = windows.filter(({ startAt, endAt }) => startAt <= from && until <= endAt);
      if (until > cutoff || (windows.length > 0 && complete.length === 0)) continue;
      const entry: Bin = bins.get(from) ?? { events: 0, last: new Map(), windows: new Set() };
      for (const window of complete) {
        const key = `${window.startAt}:${window.endAt}`;
        entry.windows.add(key);
        if (obs.position) {
          const points = archived.get(key) ?? new Map();
          points.set(i, obs.position);
          archived.set(key, points);
        }
      }
      const previous = entry.last.get(i);
      if (!previous || previous.at < obs.observedAt) {
        entry.last.set(i, {
          at: obs.observedAt,
          status,
          ...(obs.position ? { position: obs.position } : {}),
        });
      } else if (previous.at === obs.observedAt && previous.status !== status) {
        entry.last.set(i, {
          at: obs.observedAt,
          status: "unknown",
          ...(obs.position ? { position: obs.position } : {}),
        });
      }
      entry.events += ambiguous ? 2 : 1;
      bins.set(from, entry);
    }
  });
  return [...bins]
    .sort(([a], [b]) => a - b)
    .map(([from, { events, last, windows }]) => ({
      from,
      until: from + FIVE_MINUTES,
      events,
      positions: new Map([
        ...[...windows].flatMap((key) => [...(archived.get(key) ?? [])]),
        ...[...last].flatMap(([i, event]) =>
          event.position ? [[i, event.position] as const] : [],
        ),
      ]),
      eventTimes: new Map([...last].map(([i, item]) => [i, item.at])),
      states: new Map([...last].map(([i, event]) => [i, event.status])),
      dropped: new Set([...last].flatMap(([i, event]) => (event.status === "quiet" ? [i] : []))),
    }));
}
