// Small checks for the fields added by the replay-catalog spec.
// Each returns the failing path or null and never throws.

/** A list of non-empty strings, for `missingWitnesses`. */
export function badStringList(x: unknown, path: string): string | null {
  if (!Array.isArray(x)) return path;
  for (let i = 0; i < x.length; i++) {
    const v: unknown = x[i];
    if (typeof v !== "string" || v.length === 0) return `${path}[${i}]`;
  }
  return null;
}

/** A finite number of at least 0, for `hoursAfterOnset`. */
export function badHours(x: unknown, path: string): string | null {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 ? null : path;
}
