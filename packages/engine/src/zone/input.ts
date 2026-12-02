/**
 * Step 1 of one update, the checks of Requirement 12.9 to 12.11 and 1.8, and the translation of
 * the caller's observations into the entries the late window stores. Pure; no input is changed.
 */
import { BIN_SECONDS } from "../baseline/slot.js";
import type { LateObservation } from "../late-data/late-window.js";
import type { EngineError } from "../types/errors.js";
import type { DetectorSettings } from "../types/settings.js";
import type { AttributionCounts, Bin, HeartbeatReport, Observation } from "../types/witness.js";
import type { FamilyId, Zone } from "../types/zone.js";
import type { AblatablePiece } from "./ablation.js";
import type { StepValue, ZoneWitness } from "./types.js";

/** The arguments of one zone update. Every time and every datum is an argument. */
export interface UpdateArgs {
  readonly zone: Zone;
  readonly descriptors: readonly ZoneWitness[];
  /** Observations of this bin, and late deliveries for bins already scored. */
  readonly observations: readonly Observation[];
  /** Heartbeat reports; each belongs to the bin that holds its time. */
  readonly reports?: readonly HeartbeatReport[];
  /** Families whose source the caller could not reach in this bin. */
  readonly unreachable?: readonly FamilyId[];
  readonly settings: DetectorSettings;
  readonly counts: AttributionCounts;
  /** The bin being scored, divisible by 300. */
  readonly bin: Bin;
  readonly retrievedAt: number;
  /** People living in the zone; null or absent gives no magnitude. */
  readonly population?: number | null;
  readonly official?: { readonly sourceId: string } | null;
  /** Pieces replaced by their neutral version, for the ablation of the Scoreboard. Default none. */
  readonly ablate?: readonly AblatablePiece[];
}

const finite = (x: unknown): boolean => typeof x === "number" && Number.isFinite(x);
const nonFinite = (path: string): EngineError => ({ code: "non_finite_input", path });
const outOfRange = (path: string): EngineError => ({ code: "out_of_range", path, unit: "count" });

function descriptorError(descriptors: readonly ZoneWitness[]): EngineError | null {
  const seen = new Set<string>();
  for (const d of descriptors) {
    if (seen.has(d.family)) return { code: "duplicate_family", family: d.family };
    seen.add(d.family);
    const missing: string[] = [];
    if (typeof d.block !== "string" || d.block === "") missing.push("block");
    if (typeof d.detects !== "boolean") missing.push("detects");
    if (typeof d.feedsAttribution !== "boolean") missing.push("feedsAttribution");
    if (missing.length > 0) return { code: "incomplete_descriptor", family: d.family, missing };
  }
  return null;
}

function observationError(o: Observation, bin: Bin, i: number): EngineError | null {
  if (!finite(o.bin) || o.bin % BIN_SECONDS !== 0) return nonFinite(`observations[${i}].bin`);
  if (o.bin > bin) return { code: "out_of_range", path: `observations[${i}].bin`, unit: "seconds" };
  if (o.kind === "device") {
    if (!finite(o.n)) return nonFinite(`observations[${i}].n`);
    if (!Number.isInteger(o.n) || o.n < 0) return outOfRange(`observations[${i}].n`);
    if (new Set(o.silentDeviceIds).size > o.n)
      return outOfRange(`observations[${i}].silentDeviceIds`);
  } else if (o.kind === "level") {
    if (o.value !== null && !finite(o.value)) return nonFinite(`observations[${i}].value`);
  } else if (o.ratio !== null && !finite(o.ratio)) return nonFinite(`observations[${i}].ratio`);
  return null;
}

/** The first typed error of the input, or null. */
export function checkInputs(a: UpdateArgs): EngineError | null {
  const bad = descriptorError(a.descriptors);
  if (bad !== null) return bad;
  if (!finite(a.bin) || a.bin % BIN_SECONDS !== 0) return nonFinite("bin");
  if (!finite(a.retrievedAt)) return nonFinite("retrievedAt");
  const known = new Set(a.descriptors.map((d) => d.family));
  const unknown = (family: string): EngineError | null =>
    known.has(family) ? null : { code: "unknown_family", family };
  for (const [i, o] of a.observations.entries()) {
    const e = unknown(o.family) ?? observationError(o, a.bin, i);
    if (e !== null) return e;
  }
  for (const [i, r] of (a.reports ?? []).entries()) {
    const e = unknown(r.family) ?? (finite(r.t) ? null : nonFinite(`reports[${i}].t`));
    if (e !== null) return e;
  }
  for (const f of a.unreachable ?? []) {
    const e = unknown(f);
    if (e !== null) return e;
  }
  if (a.population !== undefined && a.population !== null && !finite(a.population)) {
    return nonFinite("population");
  }
  return null;
}

/** The late-window entries of one call, for the zone `a.zone` only. */
export function toEntries(a: UpdateArgs): LateObservation<StepValue>[] {
  const out: LateObservation<StepValue>[] = [];
  for (const o of a.observations) {
    if (o.zone !== a.zone) continue;
    if (o.kind === "device") {
      const ids = [...new Set(o.silentDeviceIds)].sort();
      out.push({
        family: o.family,
        bin: o.bin,
        id: "devices",
        value: { kind: "device", n: o.n, silentDeviceIds: ids },
      });
    } else if (o.kind === "level") {
      out.push({
        family: o.family,
        bin: o.bin,
        id: o.signal,
        value: { kind: "level", value: o.value },
      });
    } else {
      out.push({
        family: o.family,
        bin: o.bin,
        id: "routes",
        value: { kind: "routes", ratio: o.ratio },
      });
    }
  }
  for (const f of a.unreachable ?? []) {
    out.push({
      family: f,
      bin: a.bin,
      id: "unreachable",
      value: { kind: "status", unreachable: true },
    });
  }
  return out;
}

/** Heartbeat reports grouped by family and bin, then by device; times are sorted and distinct. */
export function reportEntries(a: UpdateArgs): LateObservation<StepValue>[] {
  const groups = new Map<
    string,
    { family: string; bin: Bin; devices: Map<string, { source: string; ts: Set<number> }> }
  >();
  for (const r of a.reports ?? []) {
    if (r.zone !== a.zone) continue;
    const bin = r.t - (((r.t % BIN_SECONDS) + BIN_SECONDS) % BIN_SECONDS);
    const key = JSON.stringify([r.family, bin]);
    const g = groups.get(key) ?? { family: r.family, bin, devices: new Map() };
    const d = g.devices.get(r.deviceId) ?? { source: r.source, ts: new Set<number>() };
    d.ts.add(r.t);
    g.devices.set(r.deviceId, d);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({
    family: g.family,
    bin: g.bin,
    id: "reports",
    value: {
      kind: "reports",
      devices: Object.fromEntries(
        [...g.devices.entries()]
          .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
          .map(([id, d]) => [id, { source: d.source, ts: [...d.ts].sort((x, y) => x - y) }]),
      ),
    },
  }));
}
