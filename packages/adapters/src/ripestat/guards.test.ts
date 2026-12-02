import { describe, expect, it } from "vitest";
import { isDateTimeString, isRipestatResponse, isRipestatStatsItem } from "./guards.js";

const item = () => ({
  timeline: [{ starttime: "2025-04-28T08:00:00", endtime: "2025-04-28T08:05:00" }],
  v4_prefixes_ris: 100,
  v6_prefixes_ris: 20,
  asns_ris: 5,
});

describe("ripestat guards", () => {
  it("accepts a minimal valid envelope and item", () => {
    const response = { status: "ok", data: { stats: [item()] } };
    expect(isRipestatResponse(response)).toBe(true);
    expect(isRipestatStatsItem(item())).toBe(true);
  });

  it("accepts null counters and an empty stats list", () => {
    expect(isRipestatStatsItem({ ...item(), asns_ris: null })).toBe(true);
    expect(isRipestatResponse({ status: "ok", data: { stats: [] } })).toBe(true);
  });

  it("rejects an envelope without data.stats", () => {
    expect(isRipestatResponse({ status: "ok", data: {} })).toBe(false);
    expect(isRipestatResponse({ status: "ok" })).toBe(false);
    expect(isRipestatResponse({ status: "ok", data: { stats: {} } })).toBe(false);
    expect(isRipestatResponse({ data: { stats: [] } })).toBe(false);
    expect(isRipestatResponse(null)).toBe(false);
  });

  it("rejects an item with an empty or missing timeline", () => {
    expect(isRipestatStatsItem({ ...item(), timeline: [] })).toBe(false);
    const noTimeline: Record<string, unknown> = { ...item() };
    delete noTimeline["timeline"];
    expect(isRipestatStatsItem(noTimeline)).toBe(false);
  });

  it("rejects an item whose starttime is not a valid date-time", () => {
    for (const starttime of ["yesterday", "2025-13-45T99:00:00", "", 1745827200, null]) {
      expect(isRipestatStatsItem({ ...item(), timeline: [{ starttime }] })).toBe(false);
    }
    expect(isDateTimeString("2025-04-28T08:00:00Z")).toBe(true);
  });

  it("rejects an item with a missing or mistyped counter", () => {
    expect(isRipestatStatsItem({ ...item(), v4_prefixes_ris: "100" })).toBe(false);
    const noCounter: Record<string, unknown> = { ...item() };
    delete noCounter["asns_ris"];
    expect(isRipestatStatsItem(noCounter)).toBe(false);
  });
});
