// Time labels: UTC time with the local time of a zone's IANA zone beside it.
// One path: the UTC part is plain arithmetic, the local part is Intl.DateTimeFormat
// with the IANA zone, so the tz database is never copied by hand into production code.
// The hand-written expectations live in the tests.

const DAY = 86400;

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));

function clock(epochSeconds: number): string {
  const s = ((Math.floor(epochSeconds) % DAY) + DAY) % DAY;
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}`;
}

/** "10:33 UTC" */
export function utcLabel(epochSeconds: number): string {
  return `${clock(epochSeconds)} UTC`;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(ianaZone: string): Intl.DateTimeFormat {
  let f = formatters.get(ianaZone);
  if (f === undefined) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: ianaZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(ianaZone, f);
  }
  return f;
}

/** "10:33 UTC (12:33 Europe/Madrid)" */
export function zoneLabel(epochSeconds: number, ianaZone: string): string {
  const local = formatterFor(ianaZone).format(new Date(Math.floor(epochSeconds) * 1000));
  return `${utcLabel(epochSeconds)} (${local} ${ianaZone})`;
}

/** ISO 8601 with an explicit offset or Z, to UTC epoch seconds. Null when it cannot be read. */
export function isoToEpoch(value: string): number | null {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}
