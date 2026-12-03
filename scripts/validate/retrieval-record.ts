// Retrieval record of the recorded fixtures: when the payloads of each source were retrieved from it.
// Written by hand once, from the time of the last commit that touched `fixtures/<source>/`
// (`git log -1 --format=%cI -- fixtures/<source>`), in UTC. A Fact of the scoreboard takes its
// `retrievedAt` from here and never from the clock of the run, so that `npm run validate` gives the
// same bytes on an unchanged tree. Changing a fixture means changing its line here.
// The folders of IODA and RIPEstat were committed in the same session as the first fixtures.

/** Source id to the UTC time its fixtures were retrieved, ISO 8601. */
export type RetrievalRecord = Readonly<Record<string, string>>;

export const RETRIEVAL_RECORD: RetrievalRecord = {
  "energy-charts": "2026-12-02T15:58:50Z",
  ioda: "2026-12-02T10:53:56Z",
  ree: "2026-12-03T05:13:59Z",
  "ripe-atlas": "2026-12-02T14:19:06Z",
  ripestat: "2026-12-02T10:53:56Z",
  "sensor-community": "2026-12-02T11:31:14Z",
  wspr: "2026-12-02T12:35:22Z",
};

const latest = (times: readonly string[]): string =>
  [...times].sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? "";

/**
 * The latest retrieval time among the named sources. A source the record does not know is left
 * out; when none is known (a figure that names no witness) it is the latest of the whole record.
 */
export function retrievedAtFor(record: RetrievalRecord, sourceIds: readonly string[]): string {
  const known = sourceIds.flatMap((id) =>
    Object.hasOwn(record, id) ? [record[id] as string] : [],
  );
  return latest(known.length > 0 ? known : Object.values(record));
}
