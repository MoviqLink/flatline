// CLI entry for `npm run validate`. The only place that touches the real file system.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { committedSettingsFile, hashSettings } from "@flatline/engine";
import type { FixtureFs } from "./fixture-discovery.ts";
import { runDetector } from "./detector-report.ts";
import { RETRIEVAL_RECORD } from "./retrieval-record.ts";
import { OUTPUT_FILES, validate } from "./run.ts";
import { README_FILE } from "./readme-block.ts";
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

const started = performance.now();
const engineVersion = (
  JSON.parse(readFileSync(at("packages/engine/package.json"), "utf8")) as { version: string }
).version;

const summary = validate({
  fs,
  write: (path, text) => {
    // The two scoreboard files, the engine statistics table and the README block are the only writes.
    if (![...OUTPUT_FILES, TABLE_FILE, README_FILE].includes(path)) {
      throw new Error(`refusing to write ${path}`);
    }
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), text);
  },
  readText: (path) => readFileSync(at(path), "utf8"),
  retrieval: RETRIEVAL_RECORD,
  engineVersion,
  settingsHash: () => hashSettings(committedSettingsFile),
  detector: (f) => runDetector(f),
});

for (const line of summary.stdout) console.log(line);
// The run time is for the console only: no versioned file holds a clock value.
console.log(`run time ${((performance.now() - started) / 1000).toFixed(1)} s`);
for (const line of summary.stderr) console.error(line);
process.exitCode = summary.exitCode;
