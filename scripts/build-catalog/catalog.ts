// Assembles every file of the catalogue in memory, validated, before anything is written.
import { validateCatalogIndex, validateReplayBundle } from "@flatline/catalog-types";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";
import type { FixtureFs } from "../validate/fixture-discovery.ts";
import { serialise } from "./budget.ts";
import { indexOf } from "./index-file.ts";
import { buildRecorded } from "./recorded.ts";
import type { BuiltEvent } from "./recorded.ts";
import { buildSimulation } from "./simulation.ts";

export const INPUTS: readonly string[] = [
  "reference/events.json",
  "reference/onsets-verified.json",
  "reference/zone-time-zones.json",
  "reference/expected.json",
  "fixtures/",
  "packages/engine/settings (committed)",
  "scripts/build-catalog/scenario/scenario.json",
];

export interface CatalogFiles {
  /** Path relative to the repository, then the text. */
  readonly files: ReadonlyMap<string, string>;
  readonly log: readonly string[];
}

const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;

export function buildCatalog(fs: FixtureFs): CatalogFiles {
  const settings = committedSettings();
  const counts = attributionCounts(fs, settings.routesIntactThreshold);
  const simulation = buildSimulation(fs, settings, counts);
  const built: BuiltEvent[] = [...buildRecorded(fs, settings, counts), simulation];
  const files = new Map<string, string>();
  const log: string[] = [];
  for (const b of built) {
    const v = validateReplayBundle(JSON.parse(b.fitted.text));
    if (!v.ok) throw new Error(`catalog/${b.entry.bundlePath}: invalid at ${v.path}`);
    files.set(`catalog/${b.entry.bundlePath}`, b.fitted.text);
    const missing = b.entry.missingWitnesses.join(", ") || "none";
    log.push(
      `${b.entry.id}: ${String(b.fitted.bundle.bins.length)} bins of ${String(300 * b.fitted.stride)} s, ` +
        `${kb(b.fitted.bytes)} compressed, missing witnesses: ${missing}`,
    );
    for (const f of b.absentFiles) log.push(`  absent: ${f}`);
  }
  const index = indexOf(
    built.map((b) => b.fitted.bundle),
    built.map((b) => b.entry),
    INPUTS,
  );
  log.push(...simulation.notes);
  const vi = validateCatalogIndex(index);
  if (!vi.ok) throw new Error(`catalog/index.json: invalid at ${vi.path}`);
  files.set("catalog/index.json", serialise(index));
  return { files, log };
}
