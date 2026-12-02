// What the detector run reads besides the fixtures: the Events with their onsets, the attribution
// counts, and the two settings objects (the committed one and the one with the factor at 1).
import { committedSettingsFile, loadSettings } from "@flatline/engine";
import type { AttributionCounts, DetectorSettings, DetectorSettingsFile } from "@flatline/engine";
import type { EventRef, FixtureFs } from "./fixture-discovery.ts";

export interface EventSpec extends EventRef {
  /** Epoch seconds. */
  readonly onset: number;
  /** Epoch seconds of the verified minute, or null where none exists (Czechia). */
  readonly verifiedOnset: number | null;
}

const epoch = (iso: string): number => Date.parse(iso) / 1000;

interface Raw {
  readonly id: string;
  readonly assumedOnsetUtc: string;
  readonly verifiedOnsetUtc?: string | null;
  readonly countries: readonly string[];
}

/** `reference/events.json` with the verified minute of `reference/onsets-verified.json`. */
export function readEvents(fs: FixtureFs): EventSpec[] {
  const events = fs.readJson("reference/events.json") as Raw[];
  const verified = fs.readJson("reference/onsets-verified.json") as { events: Raw[] };
  const byId = new Map(verified.events.map((e) => [e.id, e.verifiedOnsetUtc ?? null]));
  return events.map((e) => {
    const v = byId.get(e.id) ?? null;
    return {
      id: e.id,
      assumedOnsetUtc: e.assumedOnsetUtc,
      countries: e.countries,
      onset: epoch(e.assumedOnsetUtc),
      verifiedOnset: v === null ? null : epoch(v),
    };
  });
}

interface ExpectedZone {
  readonly routingMinOverNormal?: { readonly v4Prefixes?: number | null };
}

/**
 * The routing counts of Requirement 19.11: every non-null `v4Prefixes` ratio of the reference set
 * is a case with a power outage, and it is "intact" at or above `routesIntactThreshold`. The
 * reference holds no internet-only Event, so the counts under that cause are absent and the
 * attribution is uncalibrated.
 */
export function attributionCounts(fs: FixtureFs, threshold: number): AttributionCounts {
  const expected = fs.readJson("reference/expected.json") as {
    events: { zones: ExpectedZone[] }[];
  };
  let intact = 0;
  let notIntact = 0;
  for (const e of expected.events) {
    for (const z of e.zones) {
      const v = z.routingMinOverNormal?.v4Prefixes;
      if (v === null || v === undefined) continue;
      if (v >= threshold) intact += 1;
      else notIntact += 1;
    }
  }
  return {
    routesIntactGivenPower: intact,
    routesNotIntactGivenPower: notIntact,
    routesIntactGivenInternet: null,
    routesNotIntactGivenInternet: null,
    countedFrom: ["reference/expected.json"],
  };
}

/** The committed settings; throws when they do not load. */
export function committedSettings(): DetectorSettings {
  const r = loadSettings();
  if (!r.ok) throw new Error(`committed settings do not load: ${JSON.stringify(r.error)}`);
  return r.value;
}

/** The committed settings with the calibration factor put back to 1: the detector of the calibration run. */
export function uncalibratedSettings(): DetectorSettings {
  const file = structuredClone(committedSettingsFile) as {
    -readonly [K in keyof DetectorSettingsFile]: DetectorSettingsFile[K];
  };
  const entry = file.settings["onsetCalibrationFactor"];
  if (entry === undefined) throw new Error("onsetCalibrationFactor is missing");
  file.settings = { ...file.settings, onsetCalibrationFactor: { ...entry, value: 1 } };
  const r = loadSettings(file);
  if (!r.ok) throw new Error(`uncalibrated settings do not load: ${JSON.stringify(r.error)}`);
  return r.value;
}
