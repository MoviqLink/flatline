// A raw value of a witness that may not be stored (IODA, RIPEstat) never reaches a written file.
// The check looks for the raw values the engine was fed in the text to write; a match is a leak
// unless a second build, with every IODA level value times SCALE_CHECK, holds the same number at
// the same place: such a number (a megawatt median, a constant) is there whatever IODA said, while
// a leaked raw value moves with the factor. A failed second build or a missing place is a leak.
import type { Observation } from "@flatline/engine";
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

const tokensIn = (text: string): number[] => {
  const clean = NO_FIGURE.reduce((t, re) => t.replace(re, " "), text);
  return [...clean.matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)].map((m) => Number(m[0]));
};

const numbersIn = (text: string): Set<number> => new Set(tokensIn(text));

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

/** The fixed factor of the second build: every IODA level value is multiplied by it. */
export const SCALE_CHECK = 1.37;

/** The same input with every level value of an IODA family multiplied by SCALE_CHECK. */
export function scaledRestricted(input: BuildInput): BuildInput {
  const scaled = (o: Observation): Observation =>
    o.kind === "level" && o.family.startsWith("ioda-") && o.value !== null
      ? { ...o, value: o.value * SCALE_CHECK }
      : o;
  const zones = input.zones.map((z) => ({
    ...z,
    observations: z.observations.map((l) => l.map(scaled)),
  }));
  return { ...input, zones };
}

/** Every number of a file by its place: its JSON path and its order inside a string, or its order. */
function placesIn(text: string): Map<string, number> {
  const out = new Map<string, number>();
  const inText = (t: string, at: string): void => {
    tokensIn(t).forEach((v, i) => out.set(`${at}#${String(i)}`, v));
  };
  const walk = (node: unknown, at: string): void => {
    if (typeof node === "number") out.set(at, node);
    else if (typeof node === "string") inText(node, at);
    else if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${at}[${String(i)}]`));
    else if (node !== null && typeof node === "object")
      for (const [k, x] of Object.entries(node)) {
        inText(k, `${at}[${JSON.stringify(k)}]:key`);
        walk(x, `${at}[${JSON.stringify(k)}]`);
      }
  };
  try {
    walk(JSON.parse(text), "");
  } catch {
    inText(text, "");
  }
  return out;
}

/**
 * The path of the first file of the first build with a restricted value that the second build
 * (null when it failed) does not hold at the same place, or null. A missing file or place is a
 * leak, and so is a match whose place cannot be named.
 */
export function findLeak(
  first: ReadonlyMap<string, string>,
  second: ReadonlyMap<string, string> | null,
  restricted: readonly number[],
): string | null {
  const watched = new Set(restricted);
  for (const [path, text] of first) {
    if (![...numbersIn(text)].some((v) => watched.has(v))) continue;
    const other = second?.get(path);
    const hits = [...placesIn(text)].filter(([, v]) => watched.has(v));
    if (other === undefined || hits.length === 0) return path;
    const theirs = placesIn(other);
    if (hits.some(([at, v]) => theirs.get(at) !== v)) return path;
  }
  return null;
}
