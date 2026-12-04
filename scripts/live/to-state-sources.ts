// The `sources` part: per source, the time of its last observation, whether it answered in this
// snapshot and its credit line. A source that did not answer keeps only the time it was last
// seen, taken from the previous reading; no value of it is carried forward. A source that is
// counted and not weighed is in no bundle: it answered when it gave its counts.
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { SourceStatus, StateFile } from "@flatline/catalog-types";
import type { BuildInput } from "../build-catalog/types.ts";
import { isoSeconds } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";
import { DEVICE_SOURCES } from "./device-coverage-info.ts";

export const COUNTED_NOTE = "Counted only: the detector does not weigh it in a live reading.";

function lastObserved(
  input: BuildInput,
  families: ReadonlySet<string>,
  start: number,
): number | null {
  let last: number | null = null;
  for (const z of input.zones) {
    z.observations.forEach((list, i) => {
      const seen = list.some(
        (o) =>
          families.has(o.family) &&
          (o.kind !== "level" || o.value !== null) &&
          (o.kind !== "routes" || o.ratio !== null),
      );
      const t = start + i * 300;
      if (seen && (last === null || t > last)) last = t;
    });
  }
  return last;
}

export function sourcesOf(
  input: BuildInput,
  results: readonly SourceResult[],
  previous: StateFile | null,
): Record<string, SourceStatus> {
  const out: Record<string, SourceStatus> = {};
  const missing = new Set(input.missingWitnesses);
  for (const e of WITNESS_REGISTRY) {
    const r = results.find((x) => x.id === e.id);
    const families = new Set(e.signals.map((s) => s.family));
    const counts = r?.answered === true ? (r.counts ?? null) : null;
    const answered = r?.answered === true && (counts !== null || !missing.has(e.id));
    const credit =
      input.creditLines.find((c) =>
        c.startsWith(e.creditLine.split(/ Last updated| <year>/)[0] as string),
      ) ?? e.creditLine.replace(/ Last updated <date>| <year>/, "");
    const seen = !answered
      ? (previous?.sources[e.id]?.lastObservationAt ?? null)
      : counts !== null
        ? Math.floor(counts.observedAt / 300) * 300
        : lastObserved(input, families, input.start);
    const unread = r?.answered === true && !answered;
    const why = unread
      ? "It answered, but its reply could not be read."
      : (r?.note ?? "No payload in this snapshot.");
    out[e.id] = {
      lastObservationAt: seen,
      answered,
      creditLine: credit,
      note: answered
        ? counts !== null
          ? COUNTED_NOTE
          : (r?.note ?? null)
        : `${why.replace(/\.?$/, ".")} ${seen === null ? "Never seen." : `Last seen ${isoSeconds(seen)}, from the previous reading.`}`,
    };
  }
  for (const [id, source] of Object.entries(DEVICE_SOURCES)) {
    const r = results.find((x) => x.id === id);
    if (r === undefined) continue;
    out[id] = {
      lastObservationAt: r.counts?.observedAt ?? previous?.sources[id]?.lastObservationAt ?? null,
      answered: r.counts !== undefined,
      creditLine: source.creditLine,
      note: r.counts === undefined ? r.note : COUNTED_NOTE,
    };
  }
  return out;
}
