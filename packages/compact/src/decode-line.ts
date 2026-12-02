import type { Level } from "@flatline/engine";
import {
  BLOCKS,
  DARK_SHARE,
  INTERVAL,
  PROBABILITY,
  TAG,
  fieldNameOf,
  kindOf,
  type FieldName,
} from "./decode-tokens.js";
import type { DecodeReason, DecodeResult, LineFields } from "./fields.js";
import { ZONE, parseTime, parseUnit } from "./format.js";
import { LEVEL_TOKEN } from "./print-line.js";
import { LINE_SETTINGS } from "./settings.js";
import { TOKENS } from "./tokens.js";

const fail = (reason: DecodeReason, field?: string): DecodeResult =>
  field === undefined ? { ok: false, reason } : { ok: false, reason, field };

const LEVELS = Object.keys(LEVEL_TOKEN) as Level[];

/**
 * Read one Answer_Line, long or short, with one parser. Total: any string gives fields or a
 * reason, and the reason names the field, never the offending text.
 */
export function decodeLine(line: string): DecodeResult {
  if (typeof line !== "string" || !/^[\x20-\x7E]*$/.test(line)) return fail("bad_character");
  const tokens = line.split(" ");
  if (tokens.some((t) => t === "")) return fail("field_out_of_range", "spacing");

  const tag = TAG.exec(tokens[0] ?? "");
  if (tag === null) return fail("field_out_of_range", "tag");
  if (tag[1] !== String(LINE_SETTINGS.formatVersion.value)) return fail("unknown_version");

  const zone = tokens[1];
  if (zone === undefined) return fail("missing_field", "zone");
  if (!ZONE.test(zone)) return fail("field_out_of_range", "zone");
  if (tokens[2] === undefined) return fail("missing_field", "time");
  const bin = parseTime(tokens[2]);
  if (bin === null) return fail("field_out_of_range", "time");
  const levelToken = tokens[3];
  if (levelToken === undefined) return fail("missing_field", "level");
  const level = LEVELS.find((l) => LEVEL_TOKEN[l] === levelToken);
  if (level === undefined) return fail("field_out_of_range", "level");

  let i = 4;
  const seen = new Set<FieldName>();
  const take = (name: FieldName): string | undefined => {
    const t = tokens[i];
    if (t === undefined || fieldNameOf(t) !== name) return undefined;
    seen.add(name);
    i += 1;
    return t;
  };

  const kindToken = take("kind");
  const kind = kindToken === undefined ? null : kindOf(kindToken);

  const pToken = take("probability");
  if (pToken === undefined) return fail("missing_field", "probability");
  const pOutage = parseUnit(PROBABILITY.exec(pToken)?.[1] ?? "");
  if (pOutage === null) return fail("field_out_of_range", "probability");

  let darkShare: number | null = null;
  let noWitness = false;
  let lower: number | null = null;
  let upper: number | null = null;
  const shareToken = take("darkShare");
  if (shareToken === TOKENS.noWitness.token) noWitness = true;
  else if (shareToken !== undefined) {
    darkShare = parseUnit(DARK_SHARE.exec(shareToken)?.[1] ?? "");
    if (darkShare === null) return fail("field_out_of_range", "darkShare");
    const ivToken = take("interval");
    if (ivToken !== undefined) {
      const m = INTERVAL.exec(ivToken);
      lower = m?.[1] === undefined ? null : parseUnit(m[1]);
      upper = parseUnit(m?.[2] ?? "");
      if (upper === null || (m?.[1] !== undefined && lower === null)) {
        return fail("field_out_of_range", "interval");
      }
    }
  }

  const blocksToken = take("blocks");
  const blocksText = blocksToken === undefined ? undefined : BLOCKS.exec(blocksToken)?.[1];
  if (blocksToken !== undefined && blocksText === undefined)
    return fail("field_out_of_range", "blocks");
  const supportingBlocks = blocksText === undefined ? null : Number(blocksText);
  const sinceToken = take("since");
  const since =
    sinceToken === undefined ? null : parseTime(sinceToken.slice(TOKENS.since.token.length));
  if (sinceToken !== undefined && since === null) return fail("field_out_of_range", "since");
  const recovering = take("easing") !== undefined;

  const extra = tokens[i];
  if (extra !== undefined) {
    const name = fieldNameOf(extra);
    if (name === null) return fail("field_out_of_range", "unknown");
    return fail(seen.has(name) ? "repeated_field" : "field_out_of_order", name);
  }

  const fields: LineFields = {
    formatVersion: LINE_SETTINGS.formatVersion.value,
    origin:
      tag[2] === TOKENS.recorded.token
        ? "recorded"
        : tag[2] === TOKENS.simulation.token
          ? "simulation"
          : "live",
    provisional: tag[3] !== undefined,
    zone,
    bin,
    level,
    kind,
    pOutage,
    darkShare,
    noWitness,
    intervalLower: lower,
    intervalUpper: upper,
    supportingBlocks,
    since,
    recovering,
  };
  return { ok: true, fields };
}
