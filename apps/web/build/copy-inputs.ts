// Copies the replay catalogue and the scoreboard into the site folder. Never creates a fake file.
import { cpSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const MISSING_CATALOGUE =
  'catalog/index.json is missing: the replay pages will show "No replay has been built yet".';
export const MISSING_SCOREBOARD =
  'validation/scoreboard.json is missing: the scoreboard page will show "No scoreboard has been built yet".';

/** Copies what exists and returns one plain line per input. */
export function copyInputs(repoRoot: string, siteDir: string): string[] {
  const notes: string[] = [];
  const catalog = join(repoRoot, "catalog");
  if (existsSync(catalog) && statSync(catalog).isDirectory()) {
    cpSync(catalog, join(siteDir, "catalog"), { recursive: true });
    if (!existsSync(join(catalog, "index.json"))) notes.push(MISSING_CATALOGUE);
    else notes.push(`Copied catalog/ (${readdirSync(catalog).length} entries).`);
  } else {
    notes.push(MISSING_CATALOGUE);
  }
  const board = join(repoRoot, "validation", "scoreboard.json");
  if (existsSync(board)) {
    cpSync(board, join(siteDir, "validation", "scoreboard.json"));
    notes.push("Copied validation/scoreboard.json.");
  } else {
    notes.push(MISSING_SCOREBOARD);
  }
  return notes;
}
