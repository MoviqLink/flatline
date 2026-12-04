// TEST SUPPORT. Recorded-looking replies of the two families that are counted and not weighed:
// the static files of Sensor.Community and the one-row answer of wspr.live. Invented values.
import { liveWindow } from "./fetch-window.ts";
import { SENSOR_DAY_URL, SENSOR_NOW_URL } from "./sources-devices.ts";

/** Places per zone in the 24-hour file; each place holds two sensors. */
export const PLACES_PER_ZONE = 12;
/** Of them, the places with no reading in the last five minutes. */
export const PLACES_QUIET = 2;
export const RADIO_COUNTS = { expected: 1500, reported: 1100 } as const;

const stamp = (t: number): string =>
  new Date(t * 1000).toISOString().slice(0, 19).replace("T", " ");

/** A static file in its real shape: one entry per sensor, the newest reading 30 s before `now`. */
export function sensorFile(zones: readonly string[], now: number, day: boolean): unknown[] {
  const places = day ? PLACES_PER_ZONE : PLACES_PER_ZONE - PLACES_QUIET;
  return zones.flatMap((z, zi) =>
    Array.from({ length: places * 2 }, (_, i) => ({
      id: 9_000_000 + zi * 1000 + i,
      sampling_rate: null,
      timestamp: stamp(now - 30 - (i % 9) * 20 - (day ? 600 : 0)),
      location: {
        id: (zi + 1) * 100 + Math.floor(i / 2),
        latitude: "40.4",
        longitude: "-3.7",
        altitude: "650.0",
        country: z,
        exact_location: 0,
        indoor: 0,
      },
      sensor: { id: 70_000 + zi * 1000 + i, pin: "1", sensor_type: { id: 14, name: "SDS011" } },
      sensordatavalues: [{ id: 1, value: "7.50", value_type: "P1" }],
    })),
  );
}

/** The answer of wspr.live to the aggregate, with `FORMAT JSONCompact`. */
export function radioAnswer(now: number, counts: object = RADIO_COUNTS): unknown {
  const row = { ...counts, newest: liveWindow(now).end - 120 };
  return {
    meta: Object.keys(row).map((name) => ({ name, type: "UInt64" })),
    data: [Object.values(row)],
    rows: 1,
    statistics: { elapsed: 0.01, rows_read: 3_000_000, bytes_read: 19_000_000 },
  };
}

/** The reply of the two sources to `url`; null when the URL is of neither. */
export function deviceReply(url: string, zones: readonly string[], now: number): unknown {
  if (url === SENSOR_NOW_URL) return sensorFile(zones, now, false);
  if (url === SENSOR_DAY_URL) return sensorFile(zones, now, true);
  return url.startsWith("https://db1.wspr.live/") ? radioAnswer(now) : null;
}
