/**
 * Shape of the one committed settings file, `src/settings/detector-settings.json`
 * (Requirement 35.1). Every fixed number is tagged with how it came to be.
 */
export type SettingKind = "derived" | "measured" | "assumption";

export interface SettingEntry<T = number> {
  readonly value: T;
  readonly kind: SettingKind;
  /** derived: the target and the formula. */
  readonly formula?: string;
  /** measured: committed files the value was measured from. */
  readonly measuredFrom?: readonly string[];
  /** measured: the script that measured it. */
  readonly measuredBy?: string;
  /** assumption: one sentence. */
  readonly meaning?: string;
  /** measured: true while the value is a placeholder that no script has measured yet. */
  readonly notYetMeasured?: boolean;
  /** Free text, used with `notYetMeasured` to say what will fill the value. */
  readonly note?: string;
}

export interface DetectorSettingsFile {
  /** Metadata, not a detector number. */
  readonly version: number;
  /** The names of every setting of kind `assumption`, listed together (Requirement 35.5). */
  readonly assumptions: readonly string[];
  readonly settings: Readonly<Record<string, SettingEntry<unknown>>>;
}

/**
 * The loaded settings, narrowed from the file by `settings/settings.ts`. Derived fields are
 * computed from the inputs they follow from and checked against the committed value.
 */
export interface DetectorSettings {
  readonly baselineWeeksMax: number;
  readonly baselineMinWeeks: number;
  readonly sameDayMinBins: number;
  readonly sameDayMinCoverage: number;
  readonly fleetDriftHalfLifeWeeks: number;
  readonly gapRingSize: number;
  readonly knownRhythmMinGaps: number;
  readonly silenceMargin: number;
  /** Seconds per heartbeat source, measured by `scripts/measure-cadence.ts`. */
  readonly cadenceFloor: Readonly<Record<string, number>>;
  readonly levelProcessNoise: number;
  readonly levelMeasurementNoise: number;
  readonly innovationGate: number;
  readonly levelDropScale: number;
  readonly episodeQuietBins: number;
  readonly fusionVarianceRule: string;
  readonly binMinCoverage: number;
  /** Baseline slot in seconds: `default` for every family, `radio` for the radio family. */
  readonly baselineSlot: Readonly<{ default: number; radio: number }>;
  readonly blockErrorRate: number;
  readonly blockThreshold: number;
  readonly transitionIn: number;
  readonly transitionOut: number;
  /** pIn / (pIn + pOut), the resting probability of the two-state model. */
  readonly restingProbability: number;
  readonly sprtAlpha: number;
  readonly sprtBeta: number;
  readonly sprtUpper: number;
  readonly sprtLower: number;
  readonly darkShareWindowBins: number;
  readonly lateWindowBins: number;
  /** Control zone-hours per allowed false alarm. */
  readonly falseAlarmTarget: number;
  /** The derived threshold, before the calibration factor. */
  readonly onsetThresholdUncalibrated: number;
  /** Measured at validation time; 1 while it has not been measured. */
  readonly onsetCalibrationFactor: number;
  /** `onsetThresholdUncalibrated` times `onsetCalibrationFactor`: the one the CUSUM uses. */
  readonly onsetThreshold: number;
  readonly outagesPerZoneYear: number;
  readonly expectedOutageHours: number;
  readonly intervalLowerQuantile: number;
  readonly intervalUpperQuantile: number;
  readonly incompleteBetaTolerance: number;
  readonly incompleteBetaMaxIterations: number;
  readonly routesIntactThreshold: number;
  readonly attributionJeffreysPrior: number;
  readonly disagreementThreshold: number;
}
