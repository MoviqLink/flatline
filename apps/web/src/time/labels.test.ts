import { describe, expect, it } from "vitest";
import { isoToEpoch, utcLabel, zoneLabel } from "./labels";

const at = (iso: string): number => Date.parse(iso) / 1000;

// Expected strings are hand-written literals, never produced by Intl. European summer time 2025 runs
// from Sunday 30 March 01:00 UTC to Sunday 26 October 01:00 UTC.
const TABLE: ReadonlyArray<readonly [string, string, string]> = [
  ["2025-04-28T10:33:00Z", "Europe/Madrid", "10:33 UTC (12:33 Europe/Madrid)"],
  ["2025-04-28T10:33:00Z", "Europe/Lisbon", "10:33 UTC (11:33 Europe/Lisbon)"],
  ["2025-01-15T12:00:00Z", "Europe/Madrid", "12:00 UTC (13:00 Europe/Madrid)"],
  ["2025-01-15T12:00:00Z", "Europe/Lisbon", "12:00 UTC (12:00 Europe/Lisbon)"],
  // March change, one second either side
  ["2025-03-30T00:59:59Z", "Europe/Madrid", "00:59 UTC (01:59 Europe/Madrid)"],
  ["2025-03-30T01:00:00Z", "Europe/Madrid", "01:00 UTC (03:00 Europe/Madrid)"],
  ["2025-03-30T00:59:59Z", "Europe/Lisbon", "00:59 UTC (00:59 Europe/Lisbon)"],
  ["2025-03-30T01:00:00Z", "Europe/Lisbon", "01:00 UTC (02:00 Europe/Lisbon)"],
  // October change, one second either side
  ["2025-10-26T00:59:59Z", "Europe/Madrid", "00:59 UTC (02:59 Europe/Madrid)"],
  ["2025-10-26T01:00:00Z", "Europe/Madrid", "01:00 UTC (02:00 Europe/Madrid)"],
  ["2025-10-26T00:59:59Z", "Europe/Lisbon", "00:59 UTC (01:59 Europe/Lisbon)"],
  ["2025-10-26T01:00:00Z", "Europe/Lisbon", "01:00 UTC (01:00 Europe/Lisbon)"],
  // midnight crossing
  ["2025-01-15T23:30:00Z", "Europe/Madrid", "23:30 UTC (00:30 Europe/Madrid)"],
  ["2025-07-01T23:30:00Z", "Europe/Lisbon", "23:30 UTC (00:30 Europe/Lisbon)"],
  // fixed-offset zone
  ["2025-01-15T20:30:00Z", "Asia/Dubai", "20:30 UTC (00:30 Asia/Dubai)"],
  ["2025-01-15T12:00:00Z", "Asia/Tokyo", "12:00 UTC (21:00 Asia/Tokyo)"],
  // Cuba: UTC-5 in winter, UTC-4 in summer (second Sunday of March 05:00 UTC to
  // first Sunday of November 05:00 UTC)
  ["2025-01-15T12:00:00Z", "America/Havana", "12:00 UTC (07:00 America/Havana)"],
  ["2025-07-01T12:00:00Z", "America/Havana", "12:00 UTC (08:00 America/Havana)"],
  ["2025-03-09T04:59:59Z", "America/Havana", "04:59 UTC (23:59 America/Havana)"],
  ["2025-03-09T05:00:00Z", "America/Havana", "05:00 UTC (01:00 America/Havana)"],
  // Chile in January is on summer time (UTC-3); Kazakhstan is UTC+5 since March 2024
  ["2025-01-15T12:00:00Z", "America/Santiago", "12:00 UTC (09:00 America/Santiago)"],
  ["2025-01-15T12:00:00Z", "Asia/Almaty", "12:00 UTC (17:00 Asia/Almaty)"],
];

describe("zoneLabel (hand-written table)", () => {
  it.each(TABLE)("%s in %s", (iso, zone, expected) => {
    expect(zoneLabel(at(iso), zone)).toBe(expected);
  });
});

describe("utcLabel and isoToEpoch", () => {
  it("formats UTC", () => {
    expect(utcLabel(at("2025-04-28T10:33:00Z"))).toBe("10:33 UTC");
  });
  it("reads ISO 8601", () => {
    expect(isoToEpoch("2025-04-28T10:33:00Z")).toBe(1745836380);
    expect(isoToEpoch("2025-04-28T12:33:00+02:00")).toBe(1745836380);
    expect(isoToEpoch("not a date")).toBeNull();
  });
});
