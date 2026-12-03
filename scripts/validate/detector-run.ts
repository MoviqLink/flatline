// Runs the detector over one zone window and keeps a summary of it. The same function serves the
// Event windows, the controls, the calibration windows and every ablation: the only things that
// change are the settings and the `ablate` list that are passed in.
import { createZoneState, updateZone } from "@flatline/engine";
import type {
  AblatablePiece,
  AttributionCounts,
  DetectorSettings,
  Kind,
  ZoneEngineState,
  ZoneResult,
} from "@flatline/engine";
import { BIN_SECONDS, WINDOW_BINS } from "./detector-bins.ts";
import type { ZoneWindowInput } from "./detector-window.ts";

export interface RunConfig {
  readonly settings: DetectorSettings;
  readonly counts: AttributionCounts;
  readonly ablate: readonly AblatablePiece[];
}

/** One alarm episode of a zone window: what level it reached and how. */
export interface EpisodeSummary {
  readonly key: number;
  readonly reachedConfirmed: boolean;
  readonly kind: Kind | null;
  readonly blocks: readonly string[];
  readonly firstConfirmedBin: number | null;
}

export interface ZoneRunSummary {
  readonly zone: string;
  readonly start: number;
  readonly sources: readonly string[];
  readonly probes: number;
  /** The onset statistic of each bin, for the calibration. */
  readonly statistic: readonly number[];
  /** Blocks of detecting Families that gave Evidence in at least one bin (Requirement 40.1). */
  readonly blocksWithData: readonly string[];
  readonly gridWitness: boolean;
  readonly firstWatchBin: number | null;
  readonly firstConfirmedBin: number | null;
  readonly kindAtFirstConfirmed: Kind | null;
  /** The same three, read only from the bin that holds the onset on; null without `onset`. */
  readonly fromOnset: {
    readonly firstWatchBin: number | null;
    readonly firstConfirmedBin: number | null;
    readonly kindAtFirstConfirmed: Kind | null;
  } | null;
  readonly firstKind: { readonly bin: number; readonly kind: Kind } | null;
  readonly blocksAtFirstConfirmed: readonly string[];
  readonly episodes: readonly EpisodeSummary[];
  /** The baseline kind each Family used, over the window: "hour_of_week" wins over "same_day". */
  readonly baselineKinds: Readonly<Record<string, "hour_of_week" | "same_day">>;
  readonly peakFusedDarkShare: number;
  /** Why the magnitude is absent at the last bin, or null when the zone has one (no population: none). */
  readonly magnitudeMissingReason: string | null;
  /** Final state, kept only when asked for (the heartbeat comparison). */
  readonly states: ReadonlyMap<number, ZoneEngineState>;
  readonly error: string | null;
}

/** Which bins the caller wants the engine state of. */
export interface RunOptions {
  readonly keepStateAt?: ReadonlySet<number>;
  /** The onset used for the figures that read only the bins from the onset on. */
  readonly onset?: number;
  /** Called with every bin and its ZoneResult after a successful update (the replay catalogue). */
  readonly onBin?: (bin: number, result: ZoneResult) => void;
  /** Number of bins to run; the validation window of WINDOW_BINS when absent. */
  readonly bins?: number;
}

export function runZoneWindow(
  input: ZoneWindowInput,
  config: RunConfig,
  options: RunOptions = {},
): ZoneRunSummary {
  const detecting = new Map(input.descriptors.map((d) => [d.family, d]));
  const blocks = new Set<string>();
  const baselineKinds: Record<string, "hour_of_week" | "same_day"> = {};
  const episodes = new Map<number, EpisodeSummary>();
  const statistic: number[] = [];
  const states = new Map<number, ZoneEngineState>();
  let state: ZoneEngineState | null = createZoneState(input.zone, input.start);
  let firstWatchBin: number | null = null;
  let firstConfirmedBin: number | null = null;
  let kindAtFirstConfirmed: Kind | null = null;
  let blocksAtFirstConfirmed: readonly string[] = [];
  let firstKind: ZoneRunSummary["firstKind"] = null;
  let peak = 0;
  let magnitudeReason: string | null = null;
  let lastKey: number | null = null;
  let error: string | null = null;
  // The bin that holds the onset: its end is after the onset.
  const onsetBin = options.onset === undefined ? null : options.onset - BIN_SECONDS + 1;
  let fromWatch: number | null = null;
  let fromConfirmed: number | null = null;
  let fromKind: Kind | null = null;
  for (let i = 0; i < (options.bins ?? WINDOW_BINS); i += 1) {
    const bin = input.start + i * BIN_SECONDS;
    const r = updateZone({
      zone: input.zone,
      descriptors: input.descriptors,
      observations: input.observations[i] ?? [],
      reports: input.reports[i] ?? [],
      settings: config.settings,
      counts: config.counts,
      bin,
      retrievedAt: bin,
      prior: state,
      ablate: config.ablate,
    });
    if (!r.ok) {
      error = JSON.stringify(r.error);
      break;
    }
    state = r.value.state;
    const res = r.value.result;
    options.onBin?.(bin, res);
    if (options.keepStateAt?.has(i) === true) states.set(i, state);
    statistic.push(state.core.view?.zoneStatistic ?? 0);
    for (const f of res.witnesses.used) {
      const d = detecting.get(f);
      if (d !== undefined && d.detects) blocks.add(d.block);
    }
    for (const [f, b] of Object.entries(res.baselines)) {
      if (b.kind === "hour_of_week" || baselineKinds[f] === undefined) baselineKinds[f] = b.kind;
    }
    peak = Math.max(peak, res.fusedDarkShare.value);
    magnitudeReason = res.magnitude === null ? res.magnitudeMissingReason : null;
    if (firstKind === null && res.attribution.kind !== "undetermined") {
      firstKind = { bin, kind: res.attribution.kind };
    }
    if (res.level === "none") continue;
    const key: number =
      res.episode.open && res.episode.openedAt !== null ? res.episode.openedAt : (lastKey ?? bin);
    lastKey = key;
    firstWatchBin ??= bin;
    const before = episodes.get(key);
    const confirmed = res.level === "confirmed";
    if (onsetBin !== null && bin >= onsetBin) {
      fromWatch ??= bin;
      if (confirmed && fromConfirmed === null) {
        fromConfirmed = bin;
        fromKind = res.attribution.kind;
      }
    }
    if (confirmed && firstConfirmedBin === null) {
      firstConfirmedBin = bin;
      kindAtFirstConfirmed = res.attribution.kind;
      blocksAtFirstConfirmed = [...res.supportingBlocks];
    }
    episodes.set(key, {
      key,
      reachedConfirmed: (before?.reachedConfirmed ?? false) || confirmed,
      kind: before?.kind ?? (confirmed ? res.attribution.kind : null),
      blocks:
        before?.reachedConfirmed === true
          ? before.blocks
          : confirmed
            ? [...res.supportingBlocks]
            : [],
      firstConfirmedBin: before?.firstConfirmedBin ?? (confirmed ? bin : null),
    });
  }
  return {
    zone: input.zone,
    start: input.start,
    sources: input.sources,
    probes: input.probes,
    statistic,
    blocksWithData: [...blocks].sort(),
    gridWitness: input.gridWitness,
    firstWatchBin,
    firstConfirmedBin,
    kindAtFirstConfirmed,
    fromOnset:
      onsetBin === null
        ? null
        : {
            firstWatchBin: fromWatch,
            firstConfirmedBin: fromConfirmed,
            kindAtFirstConfirmed: fromKind,
          },
    firstKind,
    blocksAtFirstConfirmed,
    episodes: [...episodes.values()].sort((a, b) => a.key - b.key),
    baselineKinds,
    peakFusedDarkShare: peak,
    magnitudeMissingReason: magnitudeReason,
    states,
    error,
  };
}
