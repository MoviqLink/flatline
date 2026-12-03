import { describe, expect, it } from "vitest";
import type { DetectorSettingsFile, SettingEntry } from "../types/settings.js";
import { canonicalJson, fnv1a32, hashSettings } from "./settings-hash.js";
import {
  committedSettingsFile,
  loadSettings,
  onsetThresholdFor,
  settingProblems,
  transitionProbabilities,
} from "./settings.js";

/** The rows of the design's settings table, and nothing else (Requirement 25.17). */
const ROWS = [
  "baselineMinWeeks",
  "baselineSlot",
  "baselineWeeksMax",
  "binMinCoverage",
  "blockErrorRate",
  "blockThreshold",
  "cadenceFloor.sensor-community",
  "cadenceFloor.wspr",
  "disagreementThreshold",
  "episodeQuietBins",
  "expectedOutageHours",
  "falseAlarmTarget",
  "fleetDriftHalfLifeWeeks",
  "fusionVarianceRule",
  "gapRingSize",
  "incompleteBetaMaxIterations",
  "incompleteBetaTolerance",
  "innovationGate",
  "intervalLowerQuantile",
  "intervalUpperQuantile",
  "knownRhythmMinGaps",
  "lateWindowBins",
  "levelDropScale",
  "levelMeasurementNoise",
  "levelProcessNoise",
  "attributionJeffreysPrior",
  "darkShareWindowBins",
  "onsetCalibrationFactor",
  "onsetThreshold",
  "onsetThresholdCalibrationWindows",
  "outagesPerZoneYear",
  "routesIntactThreshold",
  "sameDayMinBins",
  "sameDayMinCoverage",
  "silenceMargin",
  "sprtAlpha",
  "sprtBeta",
  "sprtLower",
  "sprtUpper",
  "transitionIn",
  "transitionOut",
];

/** The assumptions the task names, plus those that were assumptions already. */
const ASSUMPTIONS = [
  "fusionVarianceRule",
  "darkShareWindowBins",
  "levelProcessNoise",
  "innovationGate",
  "levelDropScale",
  "lateWindowBins",
  "fleetDriftHalfLifeWeeks",
  "episodeQuietBins",
  "disagreementThreshold",
  "outagesPerZoneYear",
  "expectedOutageHours",
  "blockErrorRate",
  "routesIntactThreshold",
  "sprtAlpha",
  "sprtBeta",
  "silenceMargin",
  "knownRhythmMinGaps",
  "sameDayMinBins",
  "sameDayMinCoverage",
  "baselineSlot",
  "falseAlarmTarget",
];

/** Stale when a setting changes; regenerate `validation/scoreboard.json` with it (25.10, 25.12). */
const COMMITTED_HASH = "059ce654";

function withEntry(name: string, entry: SettingEntry<unknown>): DetectorSettingsFile {
  const file = committedSettingsFile;
  return { ...file, settings: { ...file.settings, [name]: entry } };
}

describe("the committed settings file", () => {
  const { settings } = committedSettingsFile;

  it("has a version number and exactly the rows of the design", () => {
    expect(committedSettingsFile.version).toBe(1);
    expect(Object.keys(settings).sort()).toEqual([...ROWS].sort());
  });

  it("gives every setting a kind, and every kind its justification", () => {
    expect(settingProblems(committedSettingsFile)).toEqual([]);
    for (const [name, entry] of Object.entries(settings)) {
      expect(["derived", "measured", "assumption"], name).toContain(entry.kind);
    }
  });

  it("lists the assumptions together, and they include the ones the design names", () => {
    const assumed = Object.entries(settings)
      .filter(([, e]) => e.kind === "assumption")
      .map(([n]) => n);
    expect([...committedSettingsFile.assumptions].sort()).toEqual(assumed.sort());
    for (const name of ASSUMPTIONS) expect(committedSettingsFile.assumptions).toContain(name);
  });

  it("holds the stated initial values", () => {
    const value = (name: string): unknown => settings[name]?.value;
    expect(value("darkShareWindowBins")).toBe(5);
    expect(value("levelProcessNoise")).toBe(0.5);
    expect(value("innovationGate")).toBe(4);
    expect(value("levelDropScale")).toBe(10);
    expect(value("lateWindowBins")).toBe(12);
    expect(value("fleetDriftHalfLifeWeeks")).toBe(4);
    expect(value("episodeQuietBins")).toBe(3);
    expect(value("disagreementThreshold")).toBe(0.25);
    expect(value("outagesPerZoneYear")).toBe(1);
    expect(value("expectedOutageHours")).toBe(6);
    expect(value("blockErrorRate")).toBe(0.05);
    expect(value("routesIntactThreshold")).toBe(0.9);
    expect(value("silenceMargin")).toBe(3);
    expect(value("falseAlarmTarget")).toBe(10000);
    expect(value("baselineSlot")).toEqual({ default: 3600, radio: 300 });
    expect(value("fusionVarianceRule")).toBe("(Σ wᵢ σᵢ)²");
  });

  it("says the disagreement threshold is not measured", () => {
    expect(settings["disagreementThreshold"]?.meaning).toMatch(/not measured/);
  });

  it("holds the calibration factor as a measured value that names its windows and its basis", () => {
    const factor = settings["onsetCalibrationFactor"];
    expect(factor?.kind).toBe("measured");
    expect(factor?.value).toBeGreaterThanOrEqual(1);
    expect(factor?.notYetMeasured).toBeUndefined();
    expect(factor?.measuredFrom?.length).toBeGreaterThan(0);
    expect(factor?.note).toMatch(/16,656 zone-hours/);
    expect(factor?.note).toMatch(/same-day/);
    const windows = settings["onsetThresholdCalibrationWindows"]?.value as string[];
    expect(windows).toHaveLength(26);
    expect(windows.every((w) => /\/(2|3)$/.test(w))).toBe(true);
  });
});

describe("the checks name the setting that is wrong (Requirements 35.6, 35.7, 25.17)", () => {
  it("names a setting with no kind", () => {
    const broken = withEntry("silenceMargin", { value: 3 } as unknown as SettingEntry<unknown>);
    expect(settingProblems(broken).map((p) => p.path)).toContain("silenceMargin");
  });

  it("names an assumption with no meaning sentence", () => {
    const broken = withEntry("silenceMargin", { value: 3, kind: "assumption" });
    expect(settingProblems(broken)).toContainEqual({
      path: "silenceMargin",
      reason: "assumption and has no meaning sentence",
    });
  });

  it("names a derived number with no formula and a measured one with no files", () => {
    const noFormula = withEntry("blockThreshold", { value: 2.99, kind: "derived" });
    expect(settingProblems(noFormula).map((p) => p.path)).toContain("blockThreshold");
    const noFiles = withEntry("cadenceFloor.wspr", {
      value: 120,
      kind: "measured",
      measuredFrom: [],
      measuredBy: "scripts/measure-cadence.ts",
    });
    expect(settingProblems(noFiles).map((p) => p.path)).toContain("cadenceFloor.wspr");
  });

  it("fails when a removed setting appears", () => {
    for (const name of ["levelMaxDrop", "gateRelearnBins", "detectionThreshold", "cusumDrift"]) {
      const broken = withEntry(name, { value: 1, kind: "assumption", meaning: "Removed." });
      expect(
        settingProblems(broken).map((p) => p.path),
        name,
      ).toContain(name);
    }
  });
});

describe("derived values", () => {
  const loaded = loadSettings();

  it("loads the committed file", () => {
    expect(loaded.ok).toBe(true);
  });

  it("gives the HMM transitions 1 / 105,192 in, 1 / 72 out and a resting probability near 0.0007", () => {
    if (!loaded.ok) throw new Error("settings did not load");
    const s = loaded.value;
    expect(s.transitionIn).toBe(1 / 105_192);
    expect(s.transitionOut).toBe(1 / 72);
    expect(s.restingProbability).toBeCloseTo(0.00068399, 8);
    expect(s.restingProbability).toBeCloseTo(72 / 105_264, 14);
  });

  it("gives the onset threshold ln 120,000 and the block threshold ln 20", () => {
    if (!loaded.ok) throw new Error("settings did not load");
    expect(loaded.value.onsetThresholdUncalibrated).toBeCloseTo(11.695247021764184, 12);
    expect(onsetThresholdFor(10_000)).toBeCloseTo(Math.log(120_000), 12);
    expect(loaded.value.onsetThreshold).toBe(
      loaded.value.onsetThresholdUncalibrated * loaded.value.onsetCalibrationFactor,
    );
    expect(loaded.value.blockThreshold).toBeCloseTo(Math.log(20), 12);
    expect(loaded.value.blockThreshold).toBeCloseTo(2.9957, 4);
  });

  it("gives Wald's thresholds ln 99, and the filter noise 1 - sqrt(0.5)", () => {
    if (!loaded.ok) throw new Error("settings did not load");
    expect(loaded.value.sprtUpper).toBeCloseTo(4.595, 3);
    expect(loaded.value.sprtLower).toBeCloseTo(-4.595, 3);
    expect(loaded.value.levelMeasurementNoise).toBeCloseTo(0.29289, 5);
  });

  it("carries the measured floors per source", () => {
    if (!loaded.ok) throw new Error("settings did not load");
    expect(Object.keys(loaded.value.cadenceFloor).sort()).toEqual(["sensor-community", "wspr"]);
  });

  it("refuses a derived value that does not follow from its inputs, naming it", () => {
    const stale = withEntry("blockThreshold", {
      ...(committedSettingsFile.settings["blockThreshold"] as SettingEntry<unknown>),
      value: 3,
    });
    const result = loadSettings(stale);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toMatchObject({ code: "invalid_settings", path: "blockThreshold" });
  });

  it("refuses transitions that are not probabilities", () => {
    expect(transitionProbabilities(105_192, 6).ok).toBe(false);
    expect(transitionProbabilities(1, 1 / 12).ok).toBe(false);
    expect(transitionProbabilities(1, 6).ok).toBe(true);
  });

  it("multiplies the onset threshold by the calibration factor when it is measured", () => {
    const factor = committedSettingsFile.settings[
      "onsetCalibrationFactor"
    ] as SettingEntry<unknown>;
    const result = loadSettings(withEntry("onsetCalibrationFactor", { ...factor, value: 2 }));
    expect(result.ok && result.value.onsetThreshold).toBeCloseTo(2 * Math.log(120_000), 12);
  });
});

describe("settings hash (Requirement 25.10)", () => {
  it("is the FNV-1a of the canonical JSON, and matches the published test vectors", () => {
    expect(fnv1a32("")).toBe("811c9dc5");
    expect(fnv1a32("a")).toBe("e40c292c");
    expect(fnv1a32("foobar")).toBe("bf9cf968");
  });

  it("canonicalises with sorted keys and no whitespace", () => {
    expect(canonicalJson({ b: [1, { z: 1, a: 2.5 }], a: "x", c: undefined })).toBe(
      '{"a":"x","b":[1,{"a":2.5,"z":1}]}',
    );
  });

  it("equals the literal committed with the test for the committed file", () => {
    expect(hashSettings(committedSettingsFile)).toBe(COMMITTED_HASH);
  });

  it("changes when one number changes", () => {
    const changed = withEntry("silenceMargin", {
      ...(committedSettingsFile.settings["silenceMargin"] as SettingEntry<unknown>),
      value: 4,
    });
    expect(hashSettings(changed)).not.toBe(COMMITTED_HASH);
  });
});
