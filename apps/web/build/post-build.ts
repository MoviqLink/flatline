// Runs after `vite build`. Inputs: dist/site, catalog/, validation/scoreboard.json, docs/SOURCES.md,
// docs/METHOD.md, WITNESS_REGISTRY. Outputs: copies, 404.html, sources.json, credit-lines.json, method.json.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { MAX_BUNDLE_KB_COMPRESSED, MAX_FIRST_LOAD_KB_COMPRESSED } from "../src/settings.ts";
import { checkBuiltAssets } from "./built-assets.ts";
import { checkDist } from "./check-dist.ts";
import { copyInputs } from "./copy-inputs.ts";
import { writeGeneratedText } from "./generated-text.ts";
import { writeReplayConsoles } from "./replay-console.ts";
import { budgetFailures, measure, report } from "./sizes.ts";
import { writeFallback } from "./spa-fallback.ts";
import { writeTerritoryIndex } from "./territory-index.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const siteDir = resolve(repoRoot, "apps/web/dist/site");

/** Reuse the main application's design tokens and Latin fonts in the monitor document. */
function writeMonitorTheme(): void {
  const assets = resolve(siteDir, "assets");
  const files = readdirSync(assets);
  const fonts = [
    ["IBM Plex Sans", "ibm-plex-sans-latin-400-normal", 400],
    ["IBM Plex Sans", "ibm-plex-sans-latin-600-normal", 600],
    ["IBM Plex Mono", "ibm-plex-mono-latin-400-normal", 400],
    ["Barlow Condensed", "barlow-condensed-latin-600-normal", 600],
  ] as const;
  const faces = fonts.map(([family, prefix, weight]) => {
    const file = files.find((name) => name.startsWith(prefix + "-") && name.endsWith(".woff2"));
    if (!file) throw new Error("Missing monitor font " + prefix);
    return `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url("${file}") format("woff2")}`;
  });
  const tokens = readFileSync(resolve(repoRoot, "apps/web/src/styles/tokens.css"), "utf8");
  writeFileSync(resolve(assets, "monitor-theme.css"), tokens + faces.join("\n") + "\n");
}

function main(): number {
  const say = (lines: string[]) => lines.forEach((l) => console.log(l));
  say(copyInputs(repoRoot, siteDir));
  writeTerritoryIndex(siteDir);
  const consoles = writeReplayConsoles(siteDir);
  console.log("Generated " + consoles.length + " replay control panels.");
  writeMonitorTheme();
  writeFallback(siteDir);
  console.log("Wrote 404.html (same content as index.html).");
  say(writeGeneratedText(repoRoot, siteDir, WITNESS_REGISTRY));
  const weights = measure(siteDir);
  say(report(weights, MAX_FIRST_LOAD_KB_COMPRESSED, MAX_BUNDLE_KB_COMPRESSED));
  const fails = [
    ...budgetFailures(weights, MAX_FIRST_LOAD_KB_COMPRESSED, MAX_BUNDLE_KB_COMPRESSED),
    ...checkDist(siteDir),
    ...checkBuiltAssets(siteDir),
  ];
  fails.forEach((f) => console.error(`FAIL: ${f}`));
  return fails.length === 0 ? 0 : 1;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`FAIL: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
