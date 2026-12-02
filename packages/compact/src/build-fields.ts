import type { ZoneResult } from "@flatline/engine";
import type { EncodeOptions, EncodeReason, LineFields, Size } from "./fields.js";
import { ZONE, isUnit, isWritableBin, roundUnit } from "./format.js";
import { LINE_SETTINGS } from "./settings.js";

export type BuildResult =
  | { readonly ok: true; readonly fields: LineFields }
  | { readonly ok: false; readonly reason: EncodeReason; readonly field: string };

/** Two digits: the grammar of the block count is `B` and one or two digits. */
const MAX_BLOCKS = 99;
const NO_WITNESS_NOTE = "No witnesses here";

const bad = (reason: EncodeReason, field: string): BuildResult => ({ ok: false, reason, field });

/**
 * Turn a ZoneResult into the values a line carries. Reads no sourceId, creditLines, magnitude or
 * kindLabel (Requirement 5.1). The kind is carried only at level confirmed (Requirement 2.7), a
 * short line carries neither the block count nor `since`, and `since` and `recovering` follow
 * the episode only while it is open (OI-4).
 */
export function buildFields(result: ZoneResult, options: EncodeOptions, size: Size): BuildResult {
  if (result.hindsight) return bad("hindsight_not_encoded", "hindsight");
  if (!ZONE.test(result.zone)) return bad("invalid_zone", "zone");
  if (!isWritableBin(result.bin)) return bad("invalid_number", "bin");
  if (!isUnit(result.pOutage.value)) return bad("invalid_number", "pOutage");

  const noWitness = result.note === NO_WITNESS_NOTE;
  const lower = result.fusedDarkShareInterval.lower;
  if (!noWitness) {
    // With no witnesses the share is not meaningful (OI-3), so it is not checked.
    if (!isUnit(result.fusedDarkShare.value)) return bad("invalid_number", "darkShare");
    if (!isUnit(result.fusedDarkShareInterval.upper.value))
      return bad("invalid_number", "interval");
    if (lower !== null && !isUnit(lower.value)) return bad("invalid_number", "interval");
  }

  const open = result.episode.open;
  const openedAt = result.episode.openedAt;
  if (open && size === "long" && !isWritableBin(openedAt)) {
    return bad("invalid_number", "episode.openedAt");
  }
  const blocks = result.supportingBlocks.length;
  if (size === "long" && blocks > MAX_BLOCKS) return bad("invalid_number", "supportingBlocks");

  return {
    ok: true,
    fields: {
      formatVersion: LINE_SETTINGS.formatVersion.value,
      origin: options.origin,
      provisional: result.provisional,
      zone: result.zone,
      bin: Math.floor(result.bin / 60) * 60,
      level: result.level,
      kind: result.level === "confirmed" ? result.kind : null,
      pOutage: roundUnit(result.pOutage.value),
      darkShare: noWitness ? null : roundUnit(result.fusedDarkShare.value),
      noWitness,
      intervalLower: noWitness || lower === null ? null : roundUnit(lower.value),
      intervalUpper: noWitness ? null : roundUnit(result.fusedDarkShareInterval.upper.value),
      supportingBlocks: size === "long" ? blocks : null,
      since: open && size === "long" && openedAt !== null ? Math.floor(openedAt / 60) * 60 : null,
      recovering: open && result.episode.recovering,
    },
  };
}
