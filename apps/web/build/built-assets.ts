// Checks that the built site holds what the control panel needs: the hero images, the favicon and
// the map library's worker file. Returns failure lines; empty means pass.
import { statSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "./sizes.ts";

export const MAX_HERO_BYTES = 120 * 1024;
export const HERO_FILES = ["hero/earth-1920.webp", "hero/earth-808.webp"];
export const WORKER_FILE = /^assets\/maplibre-gl-worker-[\w-]+\.js$/;

export function checkBuiltAssets(siteDir: string): string[] {
  const files = listFiles(siteDir);
  const fails: string[] = [];
  for (const f of [...HERO_FILES, "favicon.svg"]) {
    if (!files.includes(f)) fails.push(`${f}: missing from the built site.`);
  }
  for (const f of HERO_FILES) {
    if (files.includes(f) && statSync(join(siteDir, f)).size > MAX_HERO_BYTES) {
      fails.push(`${f} exceeds ${MAX_HERO_BYTES / 1024} KB.`);
    }
  }
  if (!files.some((f) => WORKER_FILE.test(f))) {
    fails.push("assets/maplibre-gl-worker-*.js is missing: the map would not draw.");
  }
  return fails;
}
