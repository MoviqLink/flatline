// Feature: observatory-map, Property 11: The time label is the UTC clock plus the zone's local clock
// Validates: Requirements 14.9, 24.7
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { zoneLabel } from "./labels";

// Independent, hand-written arithmetic. Nothing here calls Intl or the code under test.
const DAY = 86400;
const two = (n: number): string => String(n).padStart(2, "0");

function clockOf(epoch: number): string {
  const s = ((epoch % DAY) + DAY) % DAY;
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}`;
}

const yearOf = (epoch: number): number => new Date(epoch * 1000).getUTCFullYear();

/** Epoch of 00:00 UTC on the nth Sunday of a month (0-based month); n = -1 is the last. */
function sunday(year: number, month: number, n: number): number {
  const sundayOnOrAfter = (day: number): number => {
    const days = Date.UTC(year, month, day) / 1000 / DAY;
    return (days + ((7 - ((days + 4) % 7)) % 7)) * DAY; // 1970-01-01 was a Thursday
  };
  if (n >= 1) return sundayOnOrAfter(1) + (n - 1) * 7 * DAY;
  const last = Date.UTC(year, month + 1, 0) / 1000 / DAY;
  return (last - ((last + 4) % 7)) * DAY;
}

type Zone = {
  readonly name: string;
  readonly offsets: readonly number[];
  offset(e: number): number;
};

const eu = (name: string, hours: number): Zone => ({
  name,
  offsets: [hours * 60, hours * 60 + 60],
  offset: (e) => {
    const y = yearOf(e);
    const summer = e >= sunday(y, 2, -1) + 3600 && e < sunday(y, 9, -1) + 3600;
    return hours * 60 + (summer ? 60 : 0);
  },
});

const ZONES: readonly Zone[] = [
  eu("Europe/Lisbon", 0),
  eu("Europe/Madrid", 1),
  {
    // Cuba: second Sunday of March 05:00 UTC to first Sunday of November 05:00 UTC
    name: "America/Havana",
    offsets: [-300, -240],
    offset: (e) => {
      const y = yearOf(e);
      const summer = e >= sunday(y, 2, 2) + 5 * 3600 && e < sunday(y, 10, 1) + 5 * 3600;
      return summer ? -240 : -300;
    },
  },
  { name: "Asia/Dubai", offsets: [240], offset: () => 240 },
];

const epoch = fc.integer({
  min: Date.UTC(2020, 0, 1) / 1000,
  max: Date.UTC(2035, 11, 31) / 1000,
});

describe("Property 11: time label", () => {
  it("UTC part, zone name and local clock follow the hand-written rules", () => {
    fc.assert(
      fc.property(epoch, fc.constantFrom(...ZONES), (e, zone) => {
        const offset = zone.offset(e);
        expect(zone.offsets).toContain(offset);
        expect(zoneLabel(e, zone.name)).toBe(
          `${clockOf(e)} UTC (${clockOf(e + offset * 60)} ${zone.name})`,
        );
      }),
      { numRuns: 500 },
    );
  });

  it("holds on instants within a minute of each change", () => {
    const near = fc.tuple(
      fc.integer({ min: 2020, max: 2035 }),
      fc.constantFrom(...ZONES),
      fc.integer({ min: -120, max: 120 }),
      fc.boolean(),
    );
    fc.assert(
      fc.property(near, ([y, zone, delta, march]) => {
        const base =
          zone.name === "America/Havana"
            ? march
              ? sunday(y, 2, 2) + 5 * 3600
              : sunday(y, 10, 1) + 5 * 3600
            : (march ? sunday(y, 2, -1) : sunday(y, 9, -1)) + 3600;
        const e = base + delta;
        expect(zoneLabel(e, zone.name)).toBe(
          `${clockOf(e)} UTC (${clockOf(e + zone.offset(e) * 60)} ${zone.name})`,
        );
      }),
      { numRuns: 300 },
    );
  });
});
