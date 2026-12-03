// A raw value of a witness that may not be stored (IODA, RIPEstat) never reaches a written file.
// The check collects the raw values the engine was fed and looks for them in the text to write.
// Only values that no engine figure can equal by chance count: not a share, a count or a time.
import type { BuildInput } from "../build-catalog/types.ts";

const distinctive = (v: number): boolean =>
  Number.isFinite(v) &&
  (Math.abs(v) >= 2000 || (!Number.isInteger(v) && Math.abs(v) > 1)) &&
  Math.abs(v) < 1e9;

/** Values that a storable witness of the same input also produced: they cannot be a leak. */
function storableValues(input: BuildInput): Set<number> {
  const out = new Set<number>();
  const sums = new Map<string, [number, number, number]>();
  for (const z of input.zones) {
    for (const list of z.observations) {
      for (const o of list) {
        if (o.kind === "level" && !o.family.startsWith("ioda-") && o.value !== null) {
          out.add(o.value);
        } else if (o.kind === "device") {
          const silent = o.silentDeviceIds.length;
          out
            .add(o.n)
            .add(silent)
            .add(o.n - silent);
          const key = o.family + "|" + o.bin;
          const t = sums.get(key) ?? [0, 0, 0];
          sums.set(key, [t[0] + o.n, t[1] + silent, t[2] + o.n - silent]);
        }
      }
    }
  }
  for (const t of sums.values()) for (const v of t) out.add(v);
  return out;
}

/** Raw level values of the witnesses that may not be stored (the IODA families). */
export function restrictedValues(input: BuildInput): number[] {
  const storable = storableValues(input);
  const out = new Set<number>();
  for (const z of input.zones) {
    for (const list of z.observations) {
      for (const o of list) {
        if (
          o.kind === "level" &&
          o.family.startsWith("ioda-") &&
          o.value !== null &&
          distinctive(o.value) &&
          !storable.has(o.value)
        ) {
          out.add(o.value);
        }
      }
    }
  }
  return [...out];
}

// Text that holds no figure: style blocks, dates with a time, bare times, hex colours.
const NO_FIGURE = [
  /<style[\s\S]*?<\/style>/gi,
  /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?/g,
  /\b\d{2}:\d{2}(?::\d{2})?\b/g,
  /#[0-9a-fA-F]{3,8}\b/g,
];

const numbersIn = (text: string): Set<number> => {
  const clean = NO_FIGURE.reduce((t, re) => t.replace(re, " "), text);
  return new Set([...clean.matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)].map((m) => Number(m[0])));
};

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
