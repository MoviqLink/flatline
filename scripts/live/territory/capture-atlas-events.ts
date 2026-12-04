import { readFileSync } from "node:fs";
import { readWatchList } from "../watch-list.ts";
import { readFile } from "./archive-input.ts";
import { atlasPositions, redactAtlas } from "./atlas-event-archive.ts";
import { epoch } from "./model.ts";
import { probeIds } from "./probe-key.ts";

const [privateOutput, inventory, start, end] = process.argv.slice(2);
const startAt = epoch(start);
const endAt = epoch(end);
if (
  privateOutput === undefined ||
  inventory === undefined ||
  startAt === null ||
  endAt === null ||
  endAt <= startAt
)
  throw new Error(
    "Usage: node capture-atlas-events.ts PRIVATE_OUTPUT PROBE_CATALOGUE.json.bz2 START_UTC END_UTC < events.json",
  );
const watch = readWatchList(readFile(new URL("../zones.json", import.meta.url)));
if (!watch.ok) throw new Error(watch.error);
const identify = probeIds(privateOutput);
const probes = atlasPositions(readFile(inventory), endAt, new Set(watch.value), identify);
const eventData: unknown = JSON.parse(readFileSync(0, "utf8"));
const output = redactAtlas(eventData, probes, startAt, endAt, identify);
process.stdout.write(JSON.stringify(output) + "\n");
