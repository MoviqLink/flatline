// Weights are gzip sizes (node:zlib, level 9), in KB of 1024 bytes.
import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const gzipBytes = (data: Uint8Array): number => gzipSync(data, { level: 9 }).length;
export const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KB`;

/** Chunks loaded on demand with the map. Excluded from first load by file-name prefix. */
export const LAZY_PREFIXES = ["vendor-maplibre", "maplibre-gl-worker", "Map-"];
const FOLD_FONTS = [
  /ibm-plex-sans-latin-400-normal-.*\.woff2$/,
  /ibm-plex-mono-latin-400-normal-.*\.woff2$/,
  /barlow-condensed-latin-(?:500|600)-normal-.*\.woff2$/,
];
/** The hero image of a wide window counts in the first load (the phone image is smaller). */
const HERO_FIRST_LOAD = /^hero\/earth-1920\.webp$/;

export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(dir, p).split("\\").join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

const base = (f: string) => f.slice(f.lastIndexOf("/") + 1);
export const isLazy = (f: string): boolean => LAZY_PREFIXES.some((p) => base(f).startsWith(p));

/** The HTML, CSS, scripts that are not lazy, and the two fonts above the fold. */
export function firstLoadFiles(files: readonly string[]): string[] {
  return files.filter(
    (f) =>
      f === "index.html" ||
      ((f.endsWith(".js") || f.endsWith(".css")) && f.startsWith("assets/") && !isLazy(f)) ||
      FOLD_FONTS.some((r) => r.test(f)) ||
      HERO_FIRST_LOAD.test(f),
  );
}

export interface Weights {
  readonly firstLoad: { file: string; bytes: number }[];
  readonly firstLoadBytes: number;
  readonly totalBytes: number;
  readonly bundles: { file: string; bytes: number }[];
}

export function measure(siteDir: string): Weights {
  const files = listFiles(siteDir);
  const size = (f: string) => gzipBytes(readFileSync(join(siteDir, f)));
  const firstLoad = firstLoadFiles(files).map((file) => ({ file, bytes: size(file) }));
  const firstLoadBytes = firstLoad.reduce((s, x) => s + x.bytes, 0);
  const extra = files.filter((f) => isLazy(f) || f === "countries.geo.json");
  const totalBytes = firstLoadBytes + extra.reduce((s, f) => s + size(f), 0);
  const bundles = files
    .filter((f) => f.startsWith("catalog/") && f.endsWith(".json"))
    .map((file) => ({ file, bytes: size(file) }));
  return { firstLoad, firstLoadBytes, totalBytes, bundles };
}

/** Failure lines for budgets exceeded. Strictly above the limit fails. */
export function budgetFailures(w: Weights, maxFirstLoadKb: number, maxBundleKb: number): string[] {
  const fails: string[] = [];
  if (w.firstLoadBytes > maxFirstLoadKb * 1024)
    fails.push(`First load ${kb(w.firstLoadBytes)} exceeds ${maxFirstLoadKb} KB.`);
  for (const b of w.bundles)
    if (b.bytes > maxBundleKb * 1024)
      fails.push(`${b.file} is ${kb(b.bytes)} compressed, over ${maxBundleKb} KB.`);
  return fails;
}

export function report(w: Weights, maxFirstLoadKb: number, maxBundleKb: number): string[] {
  const lines = ["Sizes are gzip (node:zlib, level 9)."];
  lines.push(`First load (before the map chunk): ${kb(w.firstLoadBytes)} of ${maxFirstLoadKb} KB`);
  for (const f of w.firstLoad) lines.push(`  ${f.file}  ${kb(f.bytes)}`);
  lines.push(`Total with the map chunk and countries.geo.json: ${kb(w.totalBytes)} (not gated)`);
  if (w.bundles.length === 0) lines.push("Replay bundles: none in dist/site/catalog.");
  for (const b of w.bundles) lines.push(`Bundle ${b.file}: ${kb(b.bytes)} of ${maxBundleKb} KB`);
  return lines;
}
