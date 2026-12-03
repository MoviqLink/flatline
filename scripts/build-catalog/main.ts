// CLI entry for `npm run build:catalog`. The only file of the folder that writes, and it writes
// under catalog/ only, after every file has been built and validated in memory.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildCatalog } from "./catalog.ts";
import { ROOT, nodeFs } from "./node-fs.ts";

try {
  const { files, log } = buildCatalog(nodeFs());
  for (const [path, text] of files) {
    if (!path.startsWith("catalog/")) throw new Error(`refusing to write ${path}`);
    mkdirSync(dirname(join(ROOT, path)), { recursive: true });
    writeFileSync(join(ROOT, path), text);
  }
  for (const line of log) console.log(line);
  console.log(`Wrote ${String(files.size)} files under catalog/.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}
