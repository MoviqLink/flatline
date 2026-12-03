// The `sources` part: per source, the time of its last observation, whether it answered in this
// snapshot and its credit line. A source that did not answer keeps only the time it was last
// seen, taken from the previous reading; no value of it is carried forward.
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { SourceStatus, StateFile } from "@flatline/catalog-types";
import type { BuildInput } from "../build-catalog/types.ts";
import { isoSeconds } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";

const NOT_READ = "Not read in a live reading: it has no window of history in one request.";
const NOT_READ_IDS: readonly string[] = ["sensor-community", "wspr"];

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
    const answered = r?.answered === true && !missing.has(e.id);
    const credit =
      input.creditLines.find((c) =>
        c.startsWith(e.creditLine.split(" Last updated")[0] as string),
      ) ?? e.creditLine.replace(" Last updated <date>", "");
    const seen = answered
      ? lastObserved(input, families, input.start)
      : (previous?.sources[e.id]?.lastObservationAt ?? null);
    const unread = r?.answered === true && missing.has(e.id);
    const why = unread
      ? "It answered, but its reply could not be read."
      : (r?.note ?? (NOT_READ_IDS.includes(e.id) ? NOT_READ : "No payload in this snapshot."));
    out[e.id] = {
      lastObservationAt: seen,
      answered,
      creditLine: credit,
      note: answered
        ? (r?.note ?? null)
        : `${why.replace(/\.?$/, ".")} ${seen === null ? "Never seen." : `Last seen ${isoSeconds(seen)}, from the previous reading.`}`,
    };
  }
  return out;
}
