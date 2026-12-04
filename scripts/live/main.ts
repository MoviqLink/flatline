// CLI entry for `npm run live:snapshot`. This reads the clock and the network,
// and writes under live-out/ (git-ignored).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../build-catalog/node-fs.ts";
import { SOURCE_TIMEOUT_MS } from "./fetch-sources.ts";
import { execute } from "./execute.ts";
import { localTerritoryCollector } from "./territory/collector.ts";
import { readWatchList } from "./watch-list.ts";

const now = Math.floor(Date.now() / 1000);
const territoryDir = process.env["FLATLINE_TERRITORY_DIR"];
const territory = (() => {
  if (!territoryDir) return;
  try {
    const zones: unknown = JSON.parse(readFileSync(join(ROOT, "scripts/live/zones.json"), "utf8"));
    const list = readWatchList(zones);
    if (!list.ok) throw new Error(list.error);
    return localTerritoryCollector(territoryDir, list.value, now);
  } catch {
    console.log("Territory capture could not be initialized.");
    return;
  }
})();

process.exitCode = await execute({
  root: ROOT,
  outDir: join(ROOT, "live-out"),
  now,
  satellite: true,
  deps: {
    fetch: globalThis.fetch,
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    timeoutMs: SOURCE_TIMEOUT_MS,
    ...(territory === undefined ? {} : { retainTerritorySource: territory.receive }),
  },
  log: (line) => console.log(line),
});
if (territory !== undefined) {
  try {
    const index = territory.save();
    console.log(
      index === null
        ? "No territory observations to save."
        : "Territory observations saved locally.",
    );
  } catch {
    console.log("Territory observations could not be written.");
  }
}
