import { ENTRIES_WORD } from "./words.js";

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** Nested records become one level of keys joined by a space. Lists of records become a count of entries. */
export function flatten(x: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x)) {
    const key = prefix === "" ? k : `${prefix} ${k}`;
    if (isRecord(v) && typeof v["value"] !== "number") Object.assign(out, flatten(v, key));
    else if (Array.isArray(v)) {
      out[key] = v.every((i) => typeof i !== "object" || i === null)
        ? v.join(", ")
        : `${String(v.length)} ${ENTRIES_WORD}`;
    } else out[key] = v;
  }
  return out;
}
