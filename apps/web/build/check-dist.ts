// Checks of the finished site folder. Returns failure lines; empty means pass.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { listFiles } from "./sizes.ts";

export const MAX_COUNTRIES_BYTES = 400 * 1024;
const TEST_FILE = /(^|\/)test-support\/|\.test\./;
const SCANNED = /\.(html|js|css)$/;
// Only a URL the browser loads counts. HTML is scanned for src and href. Scripts and styles are scanned
// for url() and fetch(): a visible link string in a library, or a namespace identifier, is not loaded.
const IN_HTML = /(?:src|href)=["']https?:\/\/[^"']+/g;
const IN_CODE = /url\(\s*["']?https?:\/\/[^)"']+|\bfetch\(\s*["']https?:\/\/[^"']+/g;

const REPLAY_SOURCE =
  'href="https://www.entsoe.eu/publications/blackout/28-april-2025-iberian-blackout/';

export const foreignUrls = (text: string, html = false): string[] =>
  text.match(html ? IN_HTML : IN_CODE) ?? [];

export function checkDist(siteDir: string): string[] {
  const fails: string[] = [];
  const files = listFiles(siteDir);
  for (const f of files) {
    if (TEST_FILE.test(f)) fails.push(`${f}: test file in the output.`);
    if (SCANNED.test(f)) {
      for (const u of foreignUrls(readFileSync(join(siteDir, f), "utf8"), f.endsWith(".html"))) {
        if (f === "repeticion-iberica.html" && u === REPLAY_SOURCE) continue;
        fails.push(`${f}: foreign origin ${u.slice(0, 80)}`);
      }
    }
  }
  if (
    files.includes("countries.geo.json") &&
    statSync(join(siteDir, "countries.geo.json")).size > MAX_COUNTRIES_BYTES
  )
    fails.push("countries.geo.json exceeds 400 KB.");
  return fails;
}
