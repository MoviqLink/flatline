import type { ZoneResult } from "@flatline/engine";
import { buildFields } from "./build-fields.js";
import type { EncodeOptions, EncodeResult, Size } from "./fields.js";
import { printLine, utf8Length } from "./print-line.js";
import { LINE_SETTINGS } from "./settings.js";

const PRINTABLE = /^[\x20-\x7E]*$/;

/**
 * Encode a ZoneResult as one Answer_Line. Total: it returns a line or a reason from a closed set
 * and throws nothing. A structurally broken input (a missing member) is reported as
 * `invalid_number` with the field "structure".
 */
export function encodeLine(result: ZoneResult, size: Size, options: EncodeOptions): EncodeResult {
  try {
    const built = buildFields(result, options, size);
    if (!built.ok) return { ok: false, reason: built.reason, field: built.field };
    const line = printLine(built.fields, size);
    const max = LINE_SETTINGS[size === "long" ? "longLineMaxBytes" : "shortLineMaxBytes"].value;
    const excluded = LINE_SETTINGS.shortExcludedCharacters.value;
    const clean =
      PRINTABLE.test(line) && (size === "long" || !excluded.some((c) => line.includes(c)));
    if (utf8Length(line) > max || !clean) return { ok: false, reason: "line_too_long" };
    return { ok: true, line };
  } catch {
    return { ok: false, reason: "invalid_number", field: "structure" };
  }
}
