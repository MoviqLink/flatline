import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { BIN_SECONDS } from "@flatline/engine";
import { isHatched } from "../rail/order.js";
import { isoToEpoch } from "../time/labels.js";
import { eventAccounts, type Restoration } from "./replay-accounts.js";

type MomentKind =
  | "onset"
  | "assumed"
  | "simulation"
  | "watch"
  | "confirmed"
  | "recovering"
  | "cleared"
  | "restoration";

export interface ReplayMoment {
  readonly kind: MomentKind;
  readonly epoch: number;
  readonly bin: number | null;
  readonly zones?: readonly string[];
  readonly restoration?: Restoration;
}

export function binOf(bins: readonly number[], at: number): number | null {
  for (let i = bins.length - 1; i >= 0; i--) {
    const bin = bins[i];
    if (bin === undefined || at < bin) continue;
    return at < bin + BIN_SECONDS ? bin : null;
  }
  return null;
}

type Check = (r: ZoneResult) => boolean;
const at = (bundle: ReplayBundle, bin: number, zone: string): ZoneResult | undefined =>
  bundle.results[zone]?.[String(bin)];

function readMoment(
  bundle: ReplayBundle,
  zones: readonly string[],
  bins: readonly number[],
  kind: MomentKind,
  check: Check,
  after?: ReadonlySet<string>,
): ReplayMoment | null {
  for (const bin of bins) {
    const matching = zones.filter((zone) => {
      const reading = at(bundle, bin, zone);
      return (
        (after === undefined || after.has(zone)) &&
        reading !== undefined &&
        !isHatched(reading) &&
        check(reading)
      );
    });
    if (matching.length > 0) return { kind, epoch: bin, bin, zones: matching };
  }
  return null;
}

function recovery(
  bundle: ReplayBundle,
  zones: readonly string[],
  bins: readonly number[],
): ReplayMoment | null {
  const reported = new Set<string>();
  for (const bin of bins) {
    const recovering = readMoment(
      bundle,
      zones,
      [bin],
      "recovering",
      (r) => r.episode.recovering,
      reported,
    );
    if (recovering !== null) return recovering;
    const cleared = readMoment(
      bundle,
      zones,
      [bin],
      "cleared",
      (r) => r.level === "none" && !r.episode.open,
      reported,
    );
    if (cleared !== null) return cleared;
    for (const zone of zones) {
      const row = at(bundle, bin, zone);
      if (row?.level === "confirmed" && !isHatched(row)) reported.add(zone);
    }
  }
  return null;
}

export function replayMoments(bundle: ReplayBundle, zone: string | null): ReplayMoment[] {
  const account = bundle.verifiedAccount;
  const assumed = isoToEpoch(account.assumedOnsetUtc) ?? bundle.bins[0] ?? 0;
  const verified = account.verifiedOnsetUtc === null ? null : isoToEpoch(account.verifiedOnsetUtc);
  const eventStart = verified ?? assumed;
  const zones = zone === null ? bundle.zones : [zone];
  const bins = bundle.bins.filter((bin) => bin + BIN_SECONDS > eventStart);
  const isSim = bundle.kind === "simulation";
  const moments: (ReplayMoment | null)[] = [
    {
      kind: isSim ? "simulation" : verified === null ? "assumed" : "onset",
      epoch: eventStart,
      bin: binOf(bundle.bins, eventStart),
    },
    readMoment(bundle, zones, bins, "watch", (r) => r.level === "watch"),
    readMoment(bundle, zones, bins, "confirmed", (r) => r.level === "confirmed"),
    recovery(bundle, zones, bins),
  ];
  if (!isSim && account.verdict === "differs" && assumed !== verified) {
    moments.push({ kind: "assumed", epoch: assumed, bin: binOf(bundle.bins, assumed) });
  }
  for (const restoration of eventAccounts[bundle.id]?.restoration ?? []) {
    const epoch = isoToEpoch(restoration.at);
    if (epoch !== null)
      moments.push({ kind: "restoration", epoch, bin: binOf(bundle.bins, epoch), restoration });
  }
  return moments.filter((m): m is ReplayMoment => m !== null).sort((a, b) => a.epoch - b.epoch);
}
