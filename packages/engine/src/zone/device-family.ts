/**
 * Device, heartbeat and routing Families for one bin (pieces 1, 2, 3a, 3b and 6). Pure.
 *
 * A heartbeat Family is stale only when no device has ever reported: silence is its signal, so a
 * zone whose devices all went quiet is not "stale". The caller reports a dead feed as unreachable
 * (Requirement 12.3), which keeps "source unreachable" apart from "devices went quiet".
 */
import { countSilentDevices, deviceEvidence, sourceStatus } from "../evidence/device-evidence.js";
import { countHeartbeat, evaluationTime, pushReport } from "../evidence/heartbeat-silence.js";
import type { DeviceRhythm } from "../evidence/heartbeat-silence.js";
import { updateFleetDrift } from "../baseline/fleet-drift.js";
import { familyCusumStep } from "../onset/cusum.js";
import { baselineFor, pushBin } from "./memory.js";
import { isAblated } from "./ablation.js";
import { neutralDeviceBaseline } from "./neutral-baseline.js";
import { isUnreachable, valuesOf } from "./family-bin.js";
import type { FamilyBin, FamilyContext } from "./family-bin.js";
import type { FamilyState } from "./types.js";

/** The CUSUM of a detecting Family after this bin; held while the Family is not fresh. */
function withCusum(state: FamilyState, c: FamilyContext, fresh: boolean, e: number): FamilyState {
  if (!c.desc.detects || !fresh) return state;
  const next = familyCusumStep(
    { cusum: state.cusum, lastZeroBin: state.cusumLastZeroBin },
    e,
    c.bin,
    c.cusumCap,
  );
  return { ...state, cusum: next.cusum + 0, cusumLastZeroBin: next.lastZeroBin };
}

/** device and heartbeat: `n` devices expected, `k` silent, and the baseline silence rate `p0`. */
export function deviceBin(prev: FamilyState, c: FamilyContext): FamilyBin {
  const { desc, bin, settings } = c;
  const heartbeat = desc.type === "heartbeat";
  const tEval = evaluationTime(bin);
  let gapRings = prev.gapRings;
  let newestAt = prev.newestAt;
  let n = 0;
  let k = 0;
  if (heartbeat) {
    const rings: Record<string, DeviceRhythm & { source: string }> = { ...gapRings };
    for (const r of valuesOf(c.obs, "reports")) {
      for (const id of Object.keys(r.value.devices).sort()) {
        const d = r.value.devices[id];
        if (d === undefined) continue;
        let state: DeviceRhythm | undefined = rings[id];
        for (const t of d.ts) {
          state = pushReport(state, t, settings);
          newestAt = Math.max(newestAt ?? t, t);
        }
        if (state !== undefined) rings[id] = { ...state, source: d.source };
      }
    }
    gapRings = rings;
  } else {
    const dev = valuesOf(c.obs, "device")[0];
    if (dev !== undefined) {
      n = dev.value.n;
      k = countSilentDevices(dev.value.silentDeviceIds);
      newestAt = Math.max(newestAt ?? bin, bin);
    }
  }
  const status = sourceStatus({
    newestObservationAt: newestAt,
    evaluatedAt: tEval,
    maxAgeSeconds: heartbeat ? Number.POSITIVE_INFINITY : desc.maxAgeSeconds,
    unreachable: isUnreachable(c.obs),
  });
  const fresh = status === "fresh";
  if (heartbeat && fresh) {
    const devices = Object.keys(gapRings)
      .sort()
      .map((id) => ({
        state: gapRings[id] as DeviceRhythm,
        source: (gapRings[id] as { source: string }).source,
      }));
    ({ n, k } = countHeartbeat(devices, tEval, settings));
  }
  if (!fresh) {
    n = 0;
    k = 0;
  }
  const fleetDrift = isAblated(c.ablate, "fleet-drift")
    ? null
    : fresh && n > 0
      ? updateFleetDrift(prev.fleetDrift, n, settings, c.episodeStart)
      : prev.fleetDrift;
  const memory =
    fresh && n > 0
      ? pushBin(
          prev.memory,
          desc.family,
          bin,
          { value: n, silent: k },
          c.slotSeconds,
          fleetDrift,
          c.episodeStart,
          settings,
        )
      : prev.memory;
  const real = baselineFor(
    memory,
    desc.family,
    desc.family,
    bin,
    c.slotSeconds,
    c.episodeStart,
    c.frozen,
    fleetDrift,
    settings,
  );
  const outcome = isAblated(c.ablate, "baseline") ? neutralDeviceBaseline(n) : real;
  const baseline = outcome.status === "ok" ? outcome.baseline : null;
  const p0 = baseline?.p0 ?? null;
  const evidence = fresh && n > 0 && p0 !== null ? deviceEvidence(n, k, p0) : 0;
  const e = Number.isFinite(evidence) ? evidence : 0;
  const state = withCusum(
    { ...prev, memory, fleetDrift, gapRings, newestAt },
    c,
    fresh,
    baseline === null || isAblated(c.ablate, "onset") ? 0 : e,
  );
  return {
    desc,
    state,
    status,
    baselineStatus: outcome.status === "ok" ? (p0 === null ? "no_baseline" : "ok") : outcome.status,
    outcomes: { [desc.family]: outcome },
    baselineInfo: baseline === null ? null : { kind: baseline.kind, weeks: baseline.weeks },
    evidence: baseline === null ? 0 : e,
    n,
    k,
    ratio: null,
    hasEvidence: baseline !== null && p0 !== null && n > 0,
  };
}

/** routing: one yes-or-no ratio per Episode; it detects nothing and has no baseline. */
export function routesBin(prev: FamilyState, c: FamilyContext): FamilyBin {
  const r = valuesOf(c.obs, "routes")[0];
  const given = r?.value.ratio ?? null;
  const fresh0 = given !== null && Number.isFinite(given);
  const lastRatio = fresh0 ? given : prev.lastRatio;
  const newestAt = fresh0 ? c.bin : prev.newestAt;
  const status = sourceStatus({
    newestObservationAt: newestAt,
    evaluatedAt: evaluationTime(c.bin),
    maxAgeSeconds: c.desc.maxAgeSeconds,
    unreachable: isUnreachable(c.obs),
  });
  return {
    desc: c.desc,
    state: { ...prev, lastRatio, newestAt },
    status,
    baselineStatus: "ok",
    outcomes: {},
    baselineInfo: null,
    evidence: 0,
    n: 0,
    k: 0,
    ratio: status === "fresh" ? lastRatio : null,
    hasEvidence: false,
  };
}
