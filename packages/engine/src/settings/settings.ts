/**
 * The Detector settings: the type narrowing of the committed file, the loader, the derived
 * values and the checks of Requirements 25 and 35.
 *
 * Pure. `committedSettingsFile` is the only touch of the outside world, and it is a JSON import
 * resolved at build time, so the engine reads no file at run time.
 */
import type { EngineResult } from "../types/errors.js";
import type {
  DetectorSettings,
  DetectorSettingsFile,
  SettingEntry,
  SettingKind,
} from "../types/settings.js";
import committed from "./detector-settings.json" with { type: "json" };

/** The committed file as data. */
export const committedSettingsFile: DetectorSettingsFile = committed as DetectorSettingsFile;

// Calendar facts of the five-minute Bin, not tunable settings.
const BINS_PER_DAY = 288;
const HOURS_PER_DAY = 24;
const BINS_PER_HOUR = 12;
const BINS_PER_YEAR = 365.25 * HOURS_PER_DAY * BINS_PER_HOUR; // 105,192

export interface TransitionProbabilities {
  /** Per Bin, normal to outage. */
  readonly pIn: number;
  /** Per Bin, outage to normal. */
  readonly pOut: number;
  /** `pIn / (pIn + pOut)`. */
  readonly resting: number;
}

/**
 * The two transition probabilities of the hidden Markov model from the two stated quantities
 * (Requirement 18.10): `outagesPerZoneYear / 105,192` and `1 / (expectedOutageHours × 12)`.
 *
 * The formulas are exact, so a pair that asks for more than one transition per Bin (or a
 * rate so small it underflows to zero) is not a probability and is refused, never clamped.
 */
export function transitionProbabilities(
  outagesPerZoneYear: number,
  expectedOutageHours: number,
): EngineResult<TransitionProbabilities> {
  const pIn = outagesPerZoneYear / BINS_PER_YEAR;
  const pOut = 1 / (expectedOutageHours * BINS_PER_HOUR);
  if (!(pIn > 0 && pIn < 1)) return invalid("outagesPerZoneYear", "pIn is not in (0, 1)");
  if (!(pOut > 0 && pOut < 1)) return invalid("expectedOutageHours", "pOut is not in (0, 1)");
  return { ok: true, value: { pIn, pOut, resting: pIn / (pIn + pOut) } };
}

/** Onset threshold before calibration: `ln(bins per day × zone-hours per false alarm / 24)`. */
export function onsetThresholdFor(falseAlarmTarget: number): number {
  return Math.log((BINS_PER_DAY * falseAlarmTarget) / HOURS_PER_DAY);
}

/** `ln(1 / blockErrorRate)` (Requirement 21.13). */
export function blockThresholdFor(blockErrorRate: number): number {
  return Math.log(1 / blockErrorRate);
}

/** Wald's thresholds `ln((1 - β) / α)` and `ln(β / (1 - α))`. */
export function sprtThresholdsFor(
  alpha: number,
  beta: number,
): { readonly upper: number; readonly lower: number } {
  return { upper: Math.log((1 - beta) / alpha), lower: Math.log(beta / (1 - alpha)) };
}

/** `1 - √q`: the measurement noise that makes the steady-state innovation variance 1. */
export function levelMeasurementNoiseFor(levelProcessNoise: number): number {
  return 1 - Math.sqrt(levelProcessNoise);
}

export interface SettingProblem {
  readonly path: string;
  readonly reason: string;
}

const KINDS: readonly SettingKind[] = ["derived", "measured", "assumption"];

/** Names that earlier drafts had and the corrected model does not (Requirements 25.15, 25.17). */
export const REMOVED_SETTINGS: readonly string[] = [
  "cusumDrift",
  "detectionThreshold",
  "darkShareDecay",
  "hmmOutageWeight",
  "hmmRecoveringWeight",
  "fusionCovarianceIntersectionWeight",
  "fusionProcessNoiseBump",
  "levelDropMean",
  "levelDropSpread",
  "levelMaxDrop",
  "gateRelearnBins",
];

function isText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Every way the metadata of one entry breaks Requirement 35.1 to 35.4. */
function entryProblems(path: string, entry: SettingEntry<unknown>): SettingProblem[] {
  const problems: SettingProblem[] = [];
  if (!KINDS.includes(entry.kind)) {
    return [{ path, reason: "has no Setting_Kind of derived, measured or assumption" }];
  }
  if (!("value" in entry)) problems.push({ path, reason: "has no value" });
  if (entry.kind === "derived" && !isText(entry.formula)) {
    problems.push({ path, reason: "derived and has no target and formula" });
  }
  if (entry.kind === "assumption" && !isText(entry.meaning)) {
    problems.push({ path, reason: "assumption and has no meaning sentence" });
  }
  if (entry.kind === "measured") {
    if (!isText(entry.measuredBy)) problems.push({ path, reason: "measured and names no script" });
    const files = entry.measuredFrom;
    if (!Array.isArray(files) || !files.every(isText)) {
      problems.push({ path, reason: "measured and has no list of files" });
    } else if (files.length === 0 && entry.notYetMeasured !== true) {
      problems.push({ path, reason: "measured and names no file it was measured from" });
    }
    if (entry.notYetMeasured === true && !isText(entry.note)) {
      problems.push({ path, reason: "not yet measured and does not say so in a note" });
    }
  }
  return problems;
}

/** The kind each named setting must have. `cadenceFloor.<source>` rows are handled by prefix. */
export const EXPECTED_KINDS: Readonly<Record<string, SettingKind>> = {
  baselineWeeksMax: "assumption",
  baselineMinWeeks: "derived",
  sameDayMinBins: "assumption",
  sameDayMinCoverage: "assumption",
  fleetDriftHalfLifeWeeks: "assumption",
  gapRingSize: "assumption",
  knownRhythmMinGaps: "assumption",
  silenceMargin: "assumption",
  levelProcessNoise: "assumption",
  levelMeasurementNoise: "derived",
  innovationGate: "assumption",
  levelDropScale: "assumption",
  episodeQuietBins: "assumption",
  fusionVarianceRule: "assumption",
  binMinCoverage: "assumption",
  baselineSlot: "assumption",
  blockThreshold: "derived",
  transitionIn: "derived",
  transitionOut: "derived",
  sprtUpper: "derived",
  sprtLower: "derived",
  darkShareWindowBins: "assumption",
  lateWindowBins: "assumption",
  falseAlarmTarget: "assumption",
  onsetThreshold: "derived",
  onsetCalibrationFactor: "measured",
  onsetThresholdCalibrationWindows: "measured",
  blockErrorRate: "assumption",
  outagesPerZoneYear: "assumption",
  expectedOutageHours: "assumption",
  intervalLowerQuantile: "assumption",
  intervalUpperQuantile: "assumption",
  incompleteBetaTolerance: "assumption",
  incompleteBetaMaxIterations: "assumption",
  routesIntactThreshold: "assumption",
  attributionJeffreysPrior: "derived",
  sprtAlpha: "assumption",
  sprtBeta: "assumption",
  disagreementThreshold: "assumption",
};

export const CADENCE_PREFIX = "cadenceFloor.";
/** The heartbeat sources that must have a measured Cadence_Floor. */
export const CADENCE_SOURCES: readonly string[] = ["sensor-community", "wspr"];

/**
 * Everything that is wrong with the shape of a settings file, with the name of each setting
 * (Requirements 25.15, 25.17, 35.1 to 35.4, 35.6, 35.7). An empty list means the file is sound.
 */
export function settingProblems(file: DetectorSettingsFile): readonly SettingProblem[] {
  const problems: SettingProblem[] = [];
  const entries = Object.entries(file.settings);
  for (const [name, entry] of entries) {
    problems.push(...entryProblems(name, entry));
    if (REMOVED_SETTINGS.includes(name))
      problems.push({ path: name, reason: "is a removed setting" });
    const expected = name.startsWith(CADENCE_PREFIX) ? "measured" : EXPECTED_KINDS[name];
    if (expected === undefined)
      problems.push({ path: name, reason: "is not a setting of the design" });
    else if (entry.kind !== expected) problems.push({ path: name, reason: `must be ${expected}` });
  }
  for (const name of Object.keys(EXPECTED_KINDS)) {
    if (!(name in file.settings)) problems.push({ path: name, reason: "is missing" });
  }
  for (const source of CADENCE_SOURCES) {
    if (!(CADENCE_PREFIX + source in file.settings)) {
      problems.push({ path: CADENCE_PREFIX + source, reason: "is missing" });
    }
  }
  const assumed = entries.filter(([, e]) => e.kind === "assumption").map(([n]) => n);
  const listed = new Set(file.assumptions);
  for (const name of assumed) {
    if (!listed.has(name))
      problems.push({ path: name, reason: "is missing from the assumptions list" });
  }
  for (const name of file.assumptions) {
    if (!assumed.includes(name))
      problems.push({ path: name, reason: "is listed but not an assumption" });
  }
  return problems;
}

function invalid(path: string, reason: string): EngineResult<never> {
  return { ok: false, error: { code: "invalid_settings", path, reason } };
}

function close(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
}

/**
 * Narrows the settings file to `DetectorSettings`. Derived values are computed from the numbers
 * they follow from and must agree with the committed value; the computed one is returned.
 */
export function loadSettings(
  json: unknown = committedSettingsFile,
): EngineResult<DetectorSettings> {
  const file = json as DetectorSettingsFile;
  if (typeof file !== "object" || file === null || typeof file.settings !== "object") {
    return invalid("", "is not a settings file");
  }
  if (!Array.isArray(file.assumptions)) return invalid("assumptions", "is missing");
  const problem = settingProblems(file)[0];
  if (problem !== undefined) return invalid(problem.path, problem.reason);

  let bad: string | undefined;
  const read = (name: string): unknown => file.settings[name]?.value;
  const num = (name: string): number => {
    const value = read(name);
    if (typeof value === "number" && Number.isFinite(value)) return value;
    bad ??= name;
    return Number.NaN;
  };
  const cadenceFloor: Record<string, number> = {};
  for (const name of Object.keys(file.settings)) {
    if (!name.startsWith(CADENCE_PREFIX)) continue;
    const value = num(name);
    if (!(value > 0)) bad ??= name;
    cadenceFloor[name.slice(CADENCE_PREFIX.length)] = value;
  }
  const slot = read("baselineSlot") as { default?: unknown; radio?: unknown } | undefined;
  const slotDefault = slot?.default;
  const slotRadio = slot?.radio;
  if (typeof slotDefault !== "number" || typeof slotRadio !== "number") bad ??= "baselineSlot";
  const rule = read("fusionVarianceRule");
  if (typeof rule !== "string") bad ??= "fusionVarianceRule";

  const levelProcessNoise = num("levelProcessNoise");
  const blockErrorRate = num("blockErrorRate");
  const falseAlarmTarget = num("falseAlarmTarget");
  const sprtAlpha = num("sprtAlpha");
  const sprtBeta = num("sprtBeta");
  const onsetCalibrationFactor = num("onsetCalibrationFactor");
  const transitions = transitionProbabilities(
    num("outagesPerZoneYear"),
    num("expectedOutageHours"),
  );
  const settled: Record<string, number> = {};
  for (const name of Object.keys(EXPECTED_KINDS)) {
    if (name === "baselineSlot" || name === "fusionVarianceRule") continue;
    if (name === "onsetThresholdCalibrationWindows") continue;
    settled[name] = num(name);
  }
  if (bad !== undefined) return invalid(bad, "is missing or is not a finite number");
  if (!transitions.ok) return transitions;
  if (!(onsetCalibrationFactor >= 1)) return invalid("onsetCalibrationFactor", "is below 1");
  if (!(levelProcessNoise > 0 && levelProcessNoise < 1)) {
    return invalid("levelProcessNoise", "is not in (0, 1)");
  }
  if (!(blockErrorRate > 0 && blockErrorRate < 1))
    return invalid("blockErrorRate", "is not in (0, 1)");
  if (!(falseAlarmTarget > 0)) return invalid("falseAlarmTarget", "is not positive");
  if (!(sprtAlpha > 0 && sprtAlpha < 1 && sprtBeta > 0 && sprtBeta < 1)) {
    return invalid("sprtAlpha", "or sprtBeta is not in (0, 1)");
  }

  const sprt = sprtThresholdsFor(sprtAlpha, sprtBeta);
  const derived: Readonly<Record<string, number>> = {
    levelMeasurementNoise: levelMeasurementNoiseFor(levelProcessNoise),
    blockThreshold: blockThresholdFor(blockErrorRate),
    transitionIn: transitions.value.pIn,
    transitionOut: transitions.value.pOut,
    sprtUpper: sprt.upper,
    sprtLower: sprt.lower,
    onsetThreshold: onsetThresholdFor(falseAlarmTarget),
  };
  for (const [name, computed] of Object.entries(derived)) {
    if (!close(settled[name] ?? Number.NaN, computed)) {
      return invalid(name, `does not follow from its inputs (computed ${String(computed)})`);
    }
  }
  const get = (name: string): number => settled[name] ?? Number.NaN;
  const uncalibrated = derived["onsetThreshold"] ?? Number.NaN;
  return {
    ok: true,
    value: {
      baselineWeeksMax: get("baselineWeeksMax"),
      baselineMinWeeks: get("baselineMinWeeks"),
      sameDayMinBins: get("sameDayMinBins"),
      sameDayMinCoverage: get("sameDayMinCoverage"),
      fleetDriftHalfLifeWeeks: get("fleetDriftHalfLifeWeeks"),
      gapRingSize: get("gapRingSize"),
      knownRhythmMinGaps: get("knownRhythmMinGaps"),
      silenceMargin: get("silenceMargin"),
      cadenceFloor,
      levelProcessNoise,
      levelMeasurementNoise: derived["levelMeasurementNoise"] ?? Number.NaN,
      innovationGate: get("innovationGate"),
      levelDropScale: get("levelDropScale"),
      episodeQuietBins: get("episodeQuietBins"),
      fusionVarianceRule: rule as string,
      binMinCoverage: get("binMinCoverage"),
      baselineSlot: { default: slotDefault as number, radio: slotRadio as number },
      blockErrorRate,
      blockThreshold: derived["blockThreshold"] ?? Number.NaN,
      transitionIn: transitions.value.pIn,
      transitionOut: transitions.value.pOut,
      restingProbability: transitions.value.resting,
      sprtAlpha,
      sprtBeta,
      sprtUpper: sprt.upper,
      sprtLower: sprt.lower,
      darkShareWindowBins: get("darkShareWindowBins"),
      lateWindowBins: get("lateWindowBins"),
      falseAlarmTarget,
      onsetThresholdUncalibrated: uncalibrated,
      onsetCalibrationFactor,
      onsetThreshold: uncalibrated * onsetCalibrationFactor,
      outagesPerZoneYear: get("outagesPerZoneYear"),
      expectedOutageHours: get("expectedOutageHours"),
      intervalLowerQuantile: get("intervalLowerQuantile"),
      intervalUpperQuantile: get("intervalUpperQuantile"),
      incompleteBetaTolerance: get("incompleteBetaTolerance"),
      incompleteBetaMaxIterations: get("incompleteBetaMaxIterations"),
      routesIntactThreshold: get("routesIntactThreshold"),
      attributionJeffreysPrior: get("attributionJeffreysPrior"),
      disagreementThreshold: get("disagreementThreshold"),
    },
  };
}
