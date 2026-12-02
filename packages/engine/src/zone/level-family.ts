/**
 * Level Families for one bin (pieces 1, 3c and 6). Pure.
 *
 * Only the signals that carry the registry evidence flag are followed. Each has its own memory,
 * baseline and Kalman filter; the Family's evidence is the equal-weight mean over the signals that
 * have a value. A null value is missing, never zero.
 */
import type { BaselineOutcome } from "../baseline/baseline.js";
import { sourceStatus } from "../evidence/device-evidence.js";
import { evaluationTime } from "../evidence/heartbeat-silence.js";
import { initialLevelState, levelStep } from "../evidence/level-evidence.js";
import { familyLevelEvidence } from "../evidence/level-bin.js";
import { familyCusumStep } from "../onset/cusum.js";
import { EMPTY_MEMORY, baselineFor, pushBin } from "./memory.js";
import { isAblated } from "./ablation.js";
import { neutralLevelBaseline } from "./neutral-baseline.js";
import { isUnreachable, valuesOf } from "./family-bin.js";
import type { BaselineStatus, FamilyBin, FamilyContext } from "./family-bin.js";
import type { FamilyState, SignalState } from "./types.js";

/** The status of the Family from the outcomes of its signals: usable if any one is. */
function familyStatus(outcomes: readonly BaselineOutcome[]): BaselineStatus {
  const usable = outcomes.some((o) => o.status === "ok" && !o.baseline.noSpread);
  if (usable) return "ok";
  if (outcomes.some((o) => o.status === "baseline_too_short")) return "baseline_too_short";
  if (outcomes.some((o) => o.status === "ok")) return "no_spread";
  return "no_baseline";
}

export function levelBin(prev: FamilyState, c: FamilyContext): FamilyBin {
  const { desc, bin, settings } = c;
  const declared = (desc.signals ?? []).filter((s) => s.evidence);
  const values = new Map(valuesOf(c.obs, "level").map((o) => [o.id, o.value.value]));
  const published = declared.some((s) => {
    const v = values.get(s.signal);
    return v !== undefined && v !== null && Number.isFinite(v);
  });
  const newestAt = published ? Math.max(prev.newestAt ?? bin, bin) : prev.newestAt;
  const status = sourceStatus({
    newestObservationAt: newestAt,
    evaluatedAt: evaluationTime(bin),
    maxAgeSeconds: desc.maxAgeSeconds,
    unreachable: isUnreachable(c.obs),
  });
  const fresh = status === "fresh";
  const signals: Record<string, SignalState> = {};
  const outcomes: Record<string, BaselineOutcome> = {};
  const evidences: { evidence: boolean; value: number | null }[] = [];
  let info: FamilyBin["baselineInfo"] = null;
  for (const s of [...declared].sort((a, b) => (a.signal < b.signal ? -1 : 1))) {
    const before: SignalState = prev.signals[s.signal] ?? {
      memory: EMPTY_MEMORY,
      filter: initialLevelState(settings),
    };
    const raw = values.get(s.signal) ?? null;
    const value = fresh && raw !== null && Number.isFinite(raw) ? raw : null;
    const memory =
      value === null
        ? before.memory
        : pushBin(
            before.memory,
            desc.family,
            bin,
            { value },
            c.slotSeconds,
            null,
            c.episodeStart,
            settings,
          );
    const key = `${desc.family}|${s.signal}`;
    const real = baselineFor(
      memory,
      desc.family,
      key,
      bin,
      c.slotSeconds,
      c.episodeStart,
      c.frozen,
      null,
      settings,
    );
    const outcome = isAblated(c.ablate, "baseline") ? neutralLevelBaseline() : real;
    outcomes[key] = outcome;
    const baseline = outcome.status === "ok" ? outcome.baseline : null;
    if (info === null && baseline !== null && !baseline.noSpread) {
      info = { kind: baseline.kind, weeks: baseline.weeks };
    }
    if (!fresh) {
      signals[s.signal] = { memory, filter: before.filter };
      evidences.push({ evidence: true, value: null });
      continue;
    }
    const gated = isAblated(c.ablate, "evidence")
      ? { ...settings, innovationGate: Number.POSITIVE_INFINITY }
      : settings;
    const step = levelStep(before.filter, value, baseline, gated, false, s.twoSided === true);
    signals[s.signal] = { memory, filter: step.state };
    evidences.push({ evidence: true, value: step.status === "ok" ? step.evidence : null });
  }
  const evidence = fresh ? familyLevelEvidence(evidences) : 0;
  const e = Number.isFinite(evidence) ? evidence : 0;
  let state: FamilyState = { ...prev, signals, newestAt };
  if (desc.detects && fresh) {
    const next = familyCusumStep(
      { cusum: prev.cusum, lastZeroBin: prev.cusumLastZeroBin },
      isAblated(c.ablate, "onset") ? 0 : e,
      bin,
      c.cusumCap,
    );
    state = { ...state, cusum: next.cusum + 0, cusumLastZeroBin: next.lastZeroBin };
  }
  return {
    desc,
    state,
    status,
    baselineStatus: familyStatus(Object.values(outcomes)),
    outcomes,
    baselineInfo: info,
    evidence: e,
    n: 0,
    k: 0,
    ratio: null,
    hasEvidence: evidences.some((x) => x.value !== null),
  };
}
