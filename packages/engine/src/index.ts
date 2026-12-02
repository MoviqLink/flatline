export type { BlockId, FamilyId, Zone } from "./types/zone.js";
export type { Certainty, Fact, Unit } from "./types/fact.js";
export { isUnitInterval, makeFact } from "./types/fact.js";
export type {
  AttributionCounts,
  Bin,
  DeviceObservation,
  HeartbeatReport,
  LevelObservation,
  Observation,
  RoutesObservation,
  WitnessDescriptor,
} from "./types/witness.js";
export type { BaselineKind, IntervalFact, Kind, Level, ZoneResult } from "./types/zone-result.js";
export type { EngineError, EngineResult } from "./types/errors.js";
export { mad, median } from "./stats/median.js";
export { lgamma, lnBeta } from "./stats/gamma.js";
export { lnIncompleteBeta } from "./stats/incomplete-beta.js";
export type { LnIncompleteBeta } from "./stats/incomplete-beta.js";
export { betaInterval, betaMatch, betaMeanVariance, betaQuantile } from "./stats/beta.js";
export type { BetaInterval, BetaMoments, BetaShape } from "./stats/beta.js";
export { lnPhiDifference, lnUpperTail } from "./stats/normal.js";
export type {
  DetectorSettings,
  DetectorSettingsFile,
  SettingEntry,
  SettingKind,
} from "./types/settings.js";
export {
  PROBE_STEP_SECONDS,
  PROBE_WINDOW_SECONDS,
  probeStatistic,
  probeWindowStarts,
} from "./reference-statistics/probe.js";
export type { DownEvent, ProbeStatistic, ProbeWindow } from "./reference-statistics/probe.js";
export { observatoryStatistic } from "./reference-statistics/observatory.js";
export type {
  ObservatorySeries,
  ObservatorySeriesResult,
} from "./reference-statistics/observatory.js";
export { routingRatio, routingStatistic } from "./reference-statistics/routing.js";
export type { RoutingPoint, RoutingResult } from "./reference-statistics/routing.js";
export {
  controlStatistic,
  meetsRow,
  SETTINGS_ROW_KEYS,
  settingsTable,
} from "./reference-statistics/control.js";
export type {
  ControlQuantiles,
  SettingsRowKey,
  SettingsTableRow,
  ZoneProbeFigures,
} from "./reference-statistics/control.js";
export { earlierWeeksSummary, earlierWeekZones } from "./reference-statistics/earlier-weeks.js";
export type {
  EarlierWeekSettingsRow,
  EarlierWeeksSummary,
  EarlierWeekWindow,
  EarlierWeekZone,
  EarlierWeekZoneInput,
  WeekOffset,
} from "./reference-statistics/earlier-weeks.js";
export { heartbeatStatistic } from "./reference-statistics/heartbeat.js";
export type { HeartbeatReportRow, HeartbeatStatistic } from "./reference-statistics/heartbeat.js";
export {
  ENERGY_CHARTS_SERIES,
  frequencyStatistic,
  gridStatistic,
} from "./reference-statistics/grid.js";
export type { FrequencyStatistic, GridPoint, GridStatistic } from "./reference-statistics/grid.js";
export {
  flattenEnergyCharts,
  flattenHeartbeat,
  flattenRedElectrica,
} from "./reference-statistics/flatten.js";
export type { FlatKind, FlatStatistic } from "./reference-statistics/flatten.js";
export { engineStatisticsFor, lookupStatistic } from "./statistics/engine-statistics.js";
export type {
  EngineStatisticsTable,
  EngineStatisticValue,
} from "./statistics/engine-statistics.js";
export {
  CADENCE_PREFIX,
  CADENCE_SOURCES,
  EXPECTED_KINDS,
  REMOVED_SETTINGS,
  blockThresholdFor,
  committedSettingsFile,
  levelMeasurementNoiseFor,
  loadSettings,
  onsetThresholdFor,
  settingProblems,
  sprtThresholdsFor,
  transitionProbabilities,
} from "./settings/settings.js";
export type { SettingProblem, TransitionProbabilities } from "./settings/settings.js";
export { canonicalJson, fnv1a32, hashSettings } from "./settings/settings-hash.js";
export type { SlotRing, SlotWeek } from "./types/slot.js";
export { BIN_SECONDS, binsPerSlot, slotOf, slotSecondsFor, slotsPerWeek } from "./baseline/slot.js";
export { MAD_TO_SIGMA, hourOfWeekBaseline, pooledSilenceRate, widen } from "./baseline/baseline.js";
export type { Baseline, BaselineOutcome } from "./baseline/baseline.js";
export {
  HEARTBEAT_WINDOW,
  OBSERVATORY_WINDOW,
  PROBE_WINDOW,
  sameDayBaseline,
  sameDayWindowFor,
  windowPoints,
} from "./baseline/same-day.js";
export type { SameDayWindow, WindowPoint } from "./baseline/same-day.js";
export { pushWeek, slideWindow, summariseSlot } from "./baseline/ring.js";
export type { SlotBin } from "./baseline/ring.js";
export { resolveBaseline } from "./baseline/resolve.js";
export type { ResolveInput } from "./baseline/resolve.js";
export {
  BINS_PER_WEEK,
  divideByDrift,
  driftRate,
  multiplyByDrift,
  updateFleetDrift,
} from "./baseline/fleet-drift.js";
export {
  baselineSilenceRate,
  batteryCounts,
  countSilentDevices,
  deviceEvidence,
  gatedDeviceEvidence,
  lnBinomialPmf,
  sourceStatus,
} from "./evidence/device-evidence.js";
export type {
  BaselineBin,
  BatteryReport,
  DeviceEvidenceResult,
  SourceState,
  SourceStatus,
} from "./evidence/device-evidence.js";
export {
  countHeartbeat,
  evaluationTime,
  hasKnownRhythm,
  isSilent,
  pushReport,
  usualInterval,
} from "./evidence/heartbeat-silence.js";
export type {
  DeviceRhythm,
  HeartbeatCount,
  HeartbeatDevice,
} from "./evidence/heartbeat-silence.js";
export {
  initialLevelState,
  levelDeviation,
  levelEvidence,
  levelStep,
  twoSidedEvidence,
} from "./evidence/level-evidence.js";
export type {
  LevelFilterState,
  LevelSettings,
  LevelStatus,
  LevelStep,
} from "./evidence/level-evidence.js";
export {
  binValue,
  familyLevelEvidence,
  frequencyBinValue,
  medianSpacing,
} from "./evidence/level-bin.js";
export type { LevelSample, SignalEvidence } from "./evidence/level-bin.js";
export { darkShareEstimate, updateFamilyDarkShare } from "./dark-share/family-dark-share.js";
export type { DarkShareEstimate, DarkShareStep } from "./dark-share/family-dark-share.js";
export { darkShareInterval } from "./dark-share/interval.js";
export {
  FUSION_VARIANCE_RULE,
  combineBlock,
  combineBlocks,
  fuseDarkShare,
  inverseVarianceWeights,
} from "./dark-share/fused-dark-share.js";
export type {
  Disagreement,
  FamilyMean,
  FusedDarkShare,
  FusionFamily,
  Moments,
} from "./dark-share/fused-dark-share.js";
export {
  advanceWindow,
  createLateWindow,
  isProvisional,
  observationKey,
  recordObservation,
} from "./late-data/late-window.js";
export type {
  LateObservation,
  LateOutcome,
  LateWindow,
  Rejection,
  RejectionReason,
  ZoneStep,
} from "./late-data/late-window.js";
export { blockWeights } from "./p-outage/block-weights.js";
export {
  INITIAL_CUSUM,
  blockStatistic,
  crossesThreshold,
  cusumStep,
  familyCusumStep,
  onsetCap,
  onsetStatistic,
  onsetThreshold,
} from "./onset/cusum.js";
export type { FamilyCusum, FamilyOnsetInput, OnsetStatistic } from "./onset/cusum.js";
export {
  forwardStep,
  pOutage,
  predictLogOdds,
  restingState,
  sigmoid,
  zoneEvidence,
} from "./p-outage/hidden-markov.js";
export type {
  FamilyEvidenceInput,
  HiddenMarkovState,
  TransitionSettings,
} from "./p-outage/hidden-markov.js";
export { INITIAL_EPISODE, episodeStep, isRecovering } from "./levels/episode.js";
export type {
  EpisodeInput,
  EpisodeSettings,
  EpisodeState,
  EpisodeStep,
  EpisodeTransition,
} from "./levels/episode.js";
export {
  INITIAL_ATTRIBUTION,
  attributionKind,
  attributionStep,
  attributionView,
} from "./attribution/sprt.js";
export type {
  AttributionInput,
  AttributionSettings,
  AttributionState,
  AttributionWeights,
} from "./attribution/sprt.js";
export {
  attributionCalibration,
  batteryChanged,
  binWeight,
  frequencyWeight,
  gridDemandWeight,
  routesStatus,
  routesWeight,
  routesYesNo,
  yesNoWeights,
} from "./attribution/weights.js";
export type {
  AttributionCalibration,
  BinContribution,
  RoutesStatus,
  YesNoCounts,
  YesNoWeights,
} from "./attribution/weights.js";
export { KIND_LABELS, computeLevel, kindLabel, levelRank } from "./levels/levels.js";
export type { LevelDecision, LevelInput, LevelThresholdSettings } from "./levels/levels.js";
export { magnitude } from "./levels/magnitude.js";
export type { MagnitudeEstimate, MagnitudeInput, OfficialFigure } from "./levels/magnitude.js";
export { factBuilder, witnessCertainty } from "./levels/facts.js";
export type { FactBuilder, RawInterval } from "./levels/facts.js";
export { assembleZoneResult } from "./levels/assemble.js";
export type { AssembleInput, FamilyShareInput } from "./levels/assemble.js";
export { hindsightCurve } from "./hindsight/hindsight.js";
export type { HindsightArgs } from "./hindsight/hindsight.js";
export { createZoneState, updateZone } from "./zone-update.js";
export { ABLATABLE_PIECES, ABLATION_NEUTRAL } from "./zone/ablation.js";
export type { AblatablePiece } from "./zone/ablation.js";
export type {
  BinView,
  FamilyState,
  FamilyType,
  StepValue,
  UpdateArgs,
  ZoneEngineState,
  ZoneSignal,
  ZoneState,
  ZoneUpdate,
  ZoneWitness,
} from "./zone-update.js";
