// Hand-written type guards for the RIPEstat country-routing-stats payload.
// Only the fields the adapter reads are checked. No schema library.

export interface RipestatTimelineEntry {
  starttime: string;
}

export interface RipestatStatsItem {
  timeline: readonly [RipestatTimelineEntry, ...RipestatTimelineEntry[]];
  v4_prefixes_ris: number | null;
  v6_prefixes_ris: number | null;
  asns_ris: number | null;
}

export interface RipestatResponse {
  status: string;
  data: { stats: readonly unknown[] };
}

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** True for an ISO 8601 date-time string that names a real instant. */
export function isDateTimeString(x: unknown): x is string {
  return typeof x === "string" && DATE_TIME.test(x) && Number.isFinite(Date.parse(x));
}

/** A counter is a finite number or null. The adapter decides what -1 and null mean. */
function isCounter(x: unknown): x is number | null {
  return x === null || (typeof x === "number" && Number.isFinite(x));
}

export function isRipestatTimelineEntry(x: unknown): x is RipestatTimelineEntry {
  return isRecord(x) && isDateTimeString(x["starttime"]);
}

/** One item of `data.stats`: non-empty timeline with a valid first starttime, plus the three counters. */
export function isRipestatStatsItem(x: unknown): x is RipestatStatsItem {
  if (!isRecord(x)) return false;
  const timeline = x["timeline"];
  if (!Array.isArray(timeline) || timeline.length === 0) return false;
  if (!isRipestatTimelineEntry(timeline[0])) return false;
  return (
    isCounter(x["v4_prefixes_ris"]) && isCounter(x["v6_prefixes_ris"]) && isCounter(x["asns_ris"])
  );
}

/** The envelope: `{ status: string, data: { stats: [] } }`. Items are checked one by one by the adapter. */
export function isRipestatResponse(x: unknown): x is RipestatResponse {
  if (!isRecord(x) || typeof x["status"] !== "string") return false;
  const data = x["data"];
  return isRecord(data) && Array.isArray(data["stats"]);
}
