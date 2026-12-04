// One run of `npm run live:snapshot`: read the previous reading's times, run the snapshot, then
// write. On any error nothing is written and the exit code is 1, so the last good reading stays.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validateStateFile } from "@flatline/catalog-types";
import type { StateFile } from "@flatline/catalog-types";
import { nodeFs } from "../build-catalog/node-fs.ts";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";
import type { FetchDeps } from "./http.ts";
import { runSnapshot } from "./snapshot.ts";
import { satelliteFiles } from "./satellite.ts";
import { readWatchList } from "./watch-list.ts";
import { writeReading } from "./write-reading.ts";

export interface ExecuteOptions {
  readonly root: string;
  readonly outDir: string;
  readonly now: number;
  readonly satellite?: boolean;
  readonly zones?: readonly string[];
  readonly deps: FetchDeps;
  readonly log: (line: string) => void;
}

function previousState(outDir: string): StateFile | null {
  const path = join(outDir, "api/v1/state.json");
  if (!existsSync(path)) return null;
  try {
    const v = validateStateFile(JSON.parse(readFileSync(path, "utf8")));
    return v.ok ? v.value : null;
  } catch {
    return null;
  }
}

/** The exit code. */
export async function execute(o: ExecuteOptions): Promise<number> {
  try {
    const refFs = nodeFs(o.root);
    const settings = committedSettings();
    const zonesRaw: unknown =
      o.zones ?? JSON.parse(readFileSync(join(o.root, "scripts/live/zones.json"), "utf8"));
    const r = await runSnapshot({
      deps: o.deps,
      zonesRaw,
      now: o.now,
      refFs,
      settings,
      counts: attributionCounts(refFs, settings.routesIntactThreshold),
      previous: previousState(o.outDir),
      refresh: true,
    });
    if (!r.ok) {
      o.log(`live snapshot failed, nothing written: ${r.error}`);
      return 1;
    }
    const files = new Map<string, string | Buffer>(r.value.files);
    const list = readWatchList(zonesRaw);
    if (o.satellite === true && list.ok) {
      try {
        const images = await satelliteFiles({ ...o, zones: list.value });
        for (const [file, contents] of images) files.set(file, contents);
        o.log(`night satellite images available: ${String(images.size - 1)}`);
      } catch {
        o.log("night satellite imagery could not be collected");
      }
    }
    writeReading(o.outDir, files);
    for (const line of r.value.log) o.log(line);
    o.log(`wrote ${String(files.size)} files under ${o.outDir}`);
    return 0;
  } catch (e) {
    o.log(`live snapshot failed, nothing written: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}
