// Two families of devices that a live reading counts and the detector does not weigh: air sensors
// (Sensor.Community) and radio receivers (WSPR). Each gives how many devices report now and how
// many are expected. Only counts leave this file: no reading, position or call sign is kept, and
// nothing is stored under a fixture path, so the engine never sees these two sources.
import { parseSensorLive } from "@flatline/adapters";
import type { LiveWindow } from "./fetch-window.ts";
import { getJson } from "./http.ts";
import type { FetchDeps, LiveCounts, SourceResult, Tally } from "./http.ts";

const SENSOR_FILES = "https://data.sensor.community/static/v2";
/** One entry per sensor with a reading in the last five minutes. */
export const SENSOR_NOW_URL = `${SENSOR_FILES}/data.json`;
/** One entry per sensor with a reading in the last 24 hours. */
export const SENSOR_DAY_URL = `${SENSOR_FILES}/data.24h.json`;
/** A receiver reports now when it was heard in the last 20 minutes of the window. */
export const RADIO_RECENT_SECONDS = 1200;
/** A source whose newest observation is older than this at the end of the window is not counted. */
export const COUNT_MAX_AGE_SECONDS = 900;
/** The same for the 24-hour file, which is rewritten every five minutes. */
const DAY_MAX_AGE_SECONDS = 3600;

const NOT_WEIGHED = "The detector does not weigh this family in a live reading.";
export const SENSOR_RULE =
  "Reporting: places with a reading in the last five minutes. Expected: places with a reading " +
  `in the last 24 hours. Counted over the watch list, with no eight-hour history. ${NOT_WEIGHED}`;
export const RADIO_RULE =
  "Worldwide only: the source gives no country. Reporting: receivers heard in the last 20 " +
  "minutes. Expected: receivers heard in the last eight hours. A receiver is heard only when it " +
  `decodes a signal, so this share moves with radio conditions. ${NOT_WEIGHED}`;
const UNREADABLE = "its reply could not be read";
const STALE = "its newest observation is too old to count";

const failed = (id: string, note: string): SourceResult => ({
  id,
  answered: false,
  files: {},
  note,
});

const counted = (id: string, counts: LiveCounts): SourceResult => ({
  id,
  answered: true,
  files: {},
  note: null,
  counts,
});

interface Places {
  /** Location ids per country. A location is one box, whatever sensors it holds. */
  readonly byZone: ReadonlyMap<string, ReadonlySet<string>>;
  readonly newest: number;
}

/** The places of one static file, or the reason it gave none. The readings are dropped here. */
async function places(deps: FetchDeps, url: string, label: string): Promise<Places | string> {
  const got = await getJson(deps, url);
  if (!got.ok) return `${label}: ${got.reason}`;
  const r = parseSensorLive(got.body);
  if (!r.ok) return UNREADABLE;
  const byZone = new Map<string, Set<string>>();
  for (const d of r.witness.devices) {
    const set = byZone.get(d.zone) ?? new Set<string>();
    set.add(d.deviceId);
    byZone.set(d.zone, set);
  }
  return { byZone, newest: r.witness.reports.at(-1)?.t ?? 0 };
}

/** Air sensors: per watched zone, the places seen in five minutes of those seen in 24 hours. */
export async function fetchSensors(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult> {
  const id = "sensor-community";
  const now = await places(deps, SENSOR_NOW_URL, "last five minutes");
  if (typeof now === "string") return failed(id, now);
  const day = await places(deps, SENSOR_DAY_URL, "last 24 hours");
  if (typeof day === "string") return failed(id, day);
  const old = (p: Places, age: number): boolean => p.newest < window.end - age;
  if (old(now, COUNT_MAX_AGE_SECONDS) || old(day, DAY_MAX_AGE_SECONDS)) return failed(id, STALE);
  const byZone: Record<string, Tally> = {};
  const total = { reported: 0, expected: 0 };
  for (const z of zones) {
    const recent = now.byZone.get(z) ?? new Set<string>();
    // A place seen in the last five minutes is expected, whichever file was written first.
    const all = new Set([...(day.byZone.get(z) ?? []), ...recent]);
    byZone[z] = { reported: recent.size, expected: all.size };
    total.reported += recent.size;
    total.expected += all.size;
  }
  const family = "citizen-sensors";
  return counted(id, { family, byZone, total, observedAt: now.newest, rule: SENSOR_RULE });
}

/** One aggregate over the window. It asks for three numbers and no call sign or position. */
export function radioQuery(w: LiveWindow): string {
  const at = (t: number): string => `toDateTime(${String(t)})`;
  return (
    "SELECT uniqExact(rx_sign) AS expected, " +
    `uniqExactIf(rx_sign, time >= ${at(w.end - RADIO_RECENT_SECONDS)}) AS reported, ` +
    "toUnixTimestamp(max(time)) AS newest FROM wspr.rx " +
    `WHERE time >= ${at(w.start)} AND time < ${at(w.end)} FORMAT JSONCompact`
  );
}

export const radioUrl = (w: LiveWindow): string =>
  `https://db1.wspr.live/?query=${encodeURIComponent(radioQuery(w))}`;

/** A count as the source writes it: a number, or its digits in a string. */
function whole(x: unknown): number | null {
  const n = typeof x === "number" ? x : typeof x === "string" && /^\d+$/.test(x) ? Number(x) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** The single row of the answer, its columns found by name. */
export function radioRow(body: unknown): (Tally & { readonly newest: number }) | null {
  const o = body as { readonly meta?: unknown; readonly data?: unknown } | null;
  if (typeof o !== "object" || o === null || !Array.isArray(o.meta)) return null;
  const row: unknown = Array.isArray(o.data) ? o.data[0] : null;
  if (!Array.isArray(row)) return null;
  const names = (o.meta as unknown[]).map((m) => (m as { name?: unknown } | null)?.name);
  const col = (name: string): number | null => whole((row as unknown[])[names.indexOf(name)]);
  const [expected, reported, newest] = [col("expected"), col("reported"), col("newest")];
  if (expected === null || reported === null || newest === null) return null;
  return reported > expected ? null : { expected, reported, newest };
}

/** Radio receivers: over the world, those heard in the last minutes of those heard in the window. */
export async function fetchRadio(deps: FetchDeps, window: LiveWindow): Promise<SourceResult> {
  const id = "wspr";
  const got = await getJson(deps, radioUrl(window));
  if (!got.ok) return failed(id, `count: ${got.reason}`);
  const r = radioRow(got.body);
  if (r === null) return failed(id, UNREADABLE);
  if (r.newest < window.end - COUNT_MAX_AGE_SECONDS) return failed(id, STALE);
  const total = { reported: r.reported, expected: r.expected };
  return counted(id, {
    family: "radio",
    byZone: {},
    total,
    observedAt: r.newest,
    rule: RADIO_RULE,
  });
}
