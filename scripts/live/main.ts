// CLI entry for `npm run live:snapshot`. The only file of the live reading that reads the clock
// and the network. It writes under live-out/ (git-ignored).
import { join } from "node:path";
import { ROOT } from "../build-catalog/node-fs.ts";
import { SOURCE_TIMEOUT_MS } from "./fetch-sources.ts";
import { execute } from "./execute.ts";

process.exitCode = await execute({
  root: ROOT,
  outDir: join(ROOT, "live-out"),
  now: Math.floor(Date.now() / 1000),
  deps: {
    fetch: globalThis.fetch,
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    timeoutMs: SOURCE_TIMEOUT_MS,
  },
  log: (line) => console.log(line),
});
