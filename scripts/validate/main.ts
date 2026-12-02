// CLI entry for `npm run validate`. The only place that touches the real file system.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { committedSettingsFile, hashSettings } from "@flatline/engine";
import type { FixtureFs } from "./fixture-discovery.ts";
import { runDetector } from "./detector-report.ts";
import { OUTPUT_FILES, validate } from "./run.ts";
import { TABLE_FILE } from "./statistics-table-writer.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const at = (path: string): string => join(root, path);

const fs: FixtureFs = {
  exists: (path) => existsSync(at(path)),
  list: (dir) => {
    try {
      return readdirSync(at(dir));
    } catch {
      return [];
    }
  },
  readJson: (path) => {
    const bytes = readFileSync(at(path));
    const text = (path.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8");
    return JSON.parse(text) as unknown;
  },
};

const summary = validate({
  fs,
  write: (path, text) => {
    // The two scoreboard files and the engine statistics table are the only files written.
    if (![...OUTPUT_FILES, TABLE_FILE].includes(path)) {
      throw new Error(`refusing to write ${path}`);
    }
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), text);
  },
  now: () => new Date().toISOString(),
  settingsHash: () => hashSettings(committedSettingsFile),
  detector: (f) => runDetector(f, () => performance.now()),
});

for (const line of summary.stdout) console.log(line);
for (const line of summary.stderr) console.error(line);
process.exitCode = summary.exitCode;
