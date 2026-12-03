// A raw value of a witness that may not be stored (IODA, RIPEstat) never reaches a written file.
// The check collects the raw values the engine was fed and looks for them in the text to write.
// Only values that no engine figure can equal by chance count: not a share, a count or a time.
import type { BuildInput } from "../build-catalog/types.ts";

const distinctive = (v: number): boolean =>
  Number.isFinite(v) &&
  (Math.abs(v) >= 2000 || (!Number.isInteger(v) && Math.abs(v) > 1)) &&
  Math.abs(v) < 1e9;

/** Raw level values of the witnesses that may not be stored (the IODA families). */
export function restrictedValues(input: BuildInput): number[] {
  const out = new Set<number>();
  for (const z of input.zones) {
    for (const list of z.observations) {
      for (const o of list) {
        if (
          o.kind === "level" &&
          o.family.startsWith("ioda-") &&
          o.value !== null &&
          distinctive(o.value)
        ) {
          out.add(o.value);
        }
      }
    }
  }
  return [...out];
}

const numbersIn = (text: string): Set<number> =>
  new Set([...text.matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)].map((m) => Number(m[0])));

/** The path of the first file that holds a restricted value, or null. */
export function findRestricted(
  files: ReadonlyMap<string, string>,
  restricted: readonly number[],
): string | null {
  if (restricted.length === 0) return null;
  for (const [path, text] of files) {
    const found = numbersIn(text);
    if (restricted.some((v) => found.has(v))) return path;
  }
  return null;
}
