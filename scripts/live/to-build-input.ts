// Fetched payloads in, the input of `buildBundle` out. The payloads go through the same loaders
// as a recorded event (loadRecorded), so the engine sees the same kind of input. A witness with
// no payload gives nothing and is named in `missingWitnesses`. Pure: no clock, network or disk.
import type { AttributionCounts, DetectorSettings } from "@flatline/engine";
import { discoverEvent } from "../validate/fixture-discovery.ts";
import type { FixtureFs } from "../validate/fixture-discovery.ts";
import { OWNER_URLS } from "../build-catalog/owners.ts";
import { loadRecorded } from "../build-catalog/fixtures.ts";
import { readZoneTimeZones, timeZonesFor } from "../build-catalog/reference.ts";
import type { BuildInput, Built } from "../build-catalog/types.ts";
import { isoSeconds } from "./fetch-window.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { memFs } from "./mem-fs.ts";
import { withOperatorCredits } from "./operator-credit.ts";

export const LIVE_EVENT = "live";

export interface LiveInputArgs {
  readonly files: Readonly<Record<string, unknown>>;
  readonly zones: readonly string[];
  readonly window: LiveWindow;
  readonly now: number;
  readonly settings: DetectorSettings;
  readonly counts: AttributionCounts;
  /** Reads reference/zone-time-zones.json. */
  readonly refFs: FixtureFs;
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** Zones the simulation scenario names have a time zone there, though the reference table lacks them. */
function scenarioTimeZones(fs: FixtureFs): Record<string, string> {
  const raw = fs.readJson("scripts/build-catalog/scenario/scenario.json") as {
    zones: { zone: string; timeZone: string }[];
  };
  return Object.fromEntries(raw.zones.map((z) => [z.zone, z.timeZone]));
}

export function liveName(lastBin: number): string {
  const d = new Date(lastBin * 1000);
  const day = `${String(d.getUTCFullYear())}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return `Live reading, ${day} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export function toBuildInput(a: LiveInputArgs): Built<BuildInput> {
  try {
    const fs = memFs(a.files);
    const ev = { id: LIVE_EVENT, assumedOnsetUtc: isoSeconds(a.window.onset), countries: a.zones };
    const loaded = loadRecorded(fs, discoverEvent(fs, ev), a.window.onset);
    const w = withOperatorCredits(loaded, a.files);
    if (w.start !== a.window.start) return { ok: false, error: "the loaded window does not match" };
    const table = { ...scenarioTimeZones(a.refFs), ...readZoneTimeZones(a.refFs) };
    return {
      ok: true,
      value: {
        id: LIVE_EVENT,
        kind: "live",
        name: liveName(a.window.lastBin),
        generatedAt: isoSeconds(a.now),
        timeZone: "UTC",
        zoneTimeZones: timeZonesFor(a.zones, table),
        start: w.start,
        binCount: w.binCount,
        binStride: 1,
        zones: w.zones,
        devices: w.devices,
        settings: a.settings,
        counts: a.counts,
        creditLines: w.creditLines,
        // A live reading has no verified account. The field is required by the type, so it
        // holds the end of the window and no source, quote or verified onset.
        account: {
          verdict: "no-precise-source",
          sourceGrade: null,
          sourceUrl: null,
          quote: null,
          localTime: null,
          verifiedOnsetUtc: null,
          assumedOnsetUtc: isoSeconds(a.window.end),
        },
        missingWitnesses: w.missingWitnesses,
        ownerUrls: OWNER_URLS,
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
