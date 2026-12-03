// Runs after `vite build`. Inputs: dist/site, catalog/, validation/scoreboard.json, docs/SOURCES.md,
// docs/METHOD.md, WITNESS_REGISTRY. Outputs: copies, 404.html, sources.json, credit-lines.json, method.json.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { MAX_BUNDLE_KB_COMPRESSED, MAX_FIRST_LOAD_KB_COMPRESSED } from "../src/settings.ts";
import { checkBuiltAssets } from "./built-assets.ts";
import { checkDist } from "./check-dist.ts";
import { copyInputs } from "./copy-inputs.ts";
import { writeGeneratedText } from "./generated-text.ts";
import { budgetFailures, measure, report } from "./sizes.ts";
import { writeFallback } from "./spa-fallback.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const siteDir = resolve(repoRoot, "apps/web/dist/site");

function main(): number {
  const say = (lines: string[]) => lines.forEach((l) => console.log(l));
  say(copyInputs(repoRoot, siteDir));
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
