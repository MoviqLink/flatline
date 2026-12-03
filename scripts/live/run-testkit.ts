// TEST SUPPORT. The arguments of a snapshot built from the fake sources of testkit.ts.
import { nodeFs } from "../build-catalog/node-fs.ts";
import { attributionCounts, committedSettings } from "../validate/detector-inputs.ts";
import type { SnapshotArgs } from "./snapshot.ts";
import { NOW, fakeDeps } from "./testkit.ts";
import type { FakeOptions } from "./testkit.ts";

export function snapshotArgs(
  o: FakeOptions,
  extra: Partial<SnapshotArgs> = {},
  now: number = NOW,
): SnapshotArgs {
  const refFs = nodeFs();
  const settings = committedSettings();
  return {
    deps: fakeDeps(o, now),
    zonesRaw: o.zones,
    now,
    refFs,
    settings,
    counts: attributionCounts(refFs, settings.routesIntactThreshold),
    previous: null,
    refresh: true,
    ...extra,
  };
}

import type { StateFile } from "@flatline/catalog-types";
import { runSnapshot } from "./snapshot.ts";

export interface Ran {
  readonly files: Map<string, string>;
  readonly state: StateFile;
  readonly log: readonly string[];
}

/** One whole snapshot over the fake sources; throws on a build error so a test reads simply. */
export async function ran(
  o: FakeOptions,
  extra: Partial<SnapshotArgs> = {},
  now: number = NOW,
): Promise<Ran> {
  const r = await runSnapshot(snapshotArgs(o, extra, now));
  if (!r.ok) throw new Error(r.error);
  const state = JSON.parse(r.value.files.get("api/v1/state.json") as string) as StateFile;
  return { files: r.value.files, state, log: r.value.log };
}
