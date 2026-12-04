// The snapshot, with everything it reads passed in: fetch, clock value, reference files, settings.
// `main.ts` is the only caller that supplies the real ones.
import type { AttributionCounts, DetectorSettings } from "@flatline/engine";
import type { StateFile } from "@flatline/catalog-types";
import { buildBundle } from "../build-catalog/bundle.ts";
import type { Built } from "../build-catalog/types.ts";
import type { FixtureFs } from "../validate/fixture-discovery.ts";
import { buildFiles } from "./build-files.ts";
import { liveWindow } from "./fetch-window.ts";
import { fetchSources, filesOf } from "./fetch-sources.ts";
import type { FetchDeps } from "./http.ts";
import { toBuildInput } from "./to-build-input.ts";
import { collectInstalled } from "./installed-power.ts";
import { collectDistributorOutages } from "./sources-distributor.ts";
import { readWatchList } from "./watch-list.ts";

export interface SnapshotArgs {
  readonly deps: FetchDeps;
  /** Parsed scripts/live/zones.json. */
  readonly zonesRaw: unknown;
  /** UTC epoch seconds. */
  readonly now: number;
  readonly refFs: FixtureFs;
  readonly settings: DetectorSettings;
  readonly counts: AttributionCounts;
  /** The state file of the previous snapshot, if any; only the times a witness was last seen are read. */
  readonly previous: StateFile | null;
  readonly refresh: boolean;
}

export interface SnapshotOut {
  readonly files: Map<string, string>;
  readonly log: readonly string[];
}

export async function runSnapshot(a: SnapshotArgs): Promise<Built<SnapshotOut>> {
  const list = readWatchList(a.zonesRaw);
  if (!list.ok) return list;
  const window = liveWindow(a.now);
  const [results, installed, distributorOutages] = await Promise.all([
    fetchSources(a.deps, list.value, window, { rotatePower: true, supplementaryDevices: true }),
    collectInstalled(a.deps, list.value, window.end, a.previous),
    collectDistributorOutages(a.deps, list.value, a.now),
  ]);
  const externalPower = await a.deps.externalPower?.(list.value, a.now).catch(() => []);
  const input = toBuildInput({
    files: filesOf(results),
    zones: list.value,
    window,
    now: a.now,
    settings: a.settings,
    counts: a.counts,
    refFs: a.refFs,
  });
  if (!input.ok) return input;
  const bundle = buildBundle(input.value);
  if (!bundle.ok) return bundle;
  const built = buildFiles({
    bundle: bundle.value,
    input: input.value,
    window,
    now: a.now,
    results,
    installed,
    distributorOutages,
    externalPower: externalPower ?? [],
    previous: a.previous,
    refresh: a.refresh,
  });
  if (!built.ok) return built;
  const log = [
    `window ${String(window.start)} to ${String(window.end)}, ${String(list.value.length)} zones, stride ${String(built.value.stride)}`,
    ...(distributorOutages["GB"] === undefined
      ? []
      : [`ukpn-live-faults: ${distributorOutages["GB"].status}`]),
    ...results.map(
      (r) =>
        `${r.id}: ${r.answered ? "answered" : "no answer"}${r.note === null ? "" : ` (${r.note})`}`,
    ),
    `missing witnesses: ${input.value.missingWitnesses.join(", ") || "none"}`,
  ];
  return { ok: true, value: { files: built.value.files, log } };
}
