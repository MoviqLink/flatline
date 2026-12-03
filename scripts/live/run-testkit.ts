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

import type { FamilyId } from "@flatline/adapters";
import type { Observation } from "@flatline/engine";
import { buildBundle } from "../build-catalog/bundle.ts";
import { START, makeInput } from "../build-catalog/testkit.ts";
import type { BuildInput } from "../build-catalog/types.ts";
import { descriptorFor } from "../validate/detector-descriptors.ts";
import type { SourceId } from "../validate/detector-descriptors.ts";
import { buildFiles } from "./build-files.ts";
import { liveWindow } from "./fetch-window.ts";

/** A live input of one bin per value: IODA level values `vs` in ES, a grid demand in PT. */
export function liveInput(
  vs: readonly number[],
  grid: readonly number[] | null = null,
): BuildInput {
  const base = makeInput({ bins: vs.length, probes: 4, darkFrom: 20, dark: 0, sensors: 0 });
  const add = (
    z: BuildInput["zones"][number],
    family: FamilyId,
    signal: string,
    src: SourceId,
    values: readonly number[],
  ) => {
    const d = descriptorFor(family, [src]);
    if (d === null) throw new Error(`no ${family} descriptor`);
    const at = (i: number): Observation => ({
      kind: "level",
      family,
      signal,
      zone: z.zone,
      bin: START + i * 300,
      value: values[i] as number,
    });
    return {
      ...z,
      descriptors: [...z.descriptors, d],
      observations: z.observations.map((l, i) => [...l, at(i)]),
    };
  };
  const zones = base.zones.map((z, zi) =>
    zi === 0
      ? add(z, "ioda-active-probing", "ping-slash24", "ioda", vs)
      : zi === 1 && grid !== null
        ? add(z, "grid", "Load", "energy-charts", grid)
        : z,
  );
  const ownerUrls = { ...base.ownerUrls, ioda: "https://ioda.inetintel.cc.gatech.edu/" };
  const generatedAt = "2026-12-03T10:00:00Z";
  return { ...base, zones, kind: "live", name: "Live reading, test", generatedAt, ownerUrls };
}

/** The files of a live reading of `input`, built as the snapshot builds them. */
export function filesOf(input: BuildInput): ReturnType<typeof buildFiles> {
  const last = START + (input.binCount - 1) * 300;
  const b = buildBundle(input);
  if (!b.ok) throw new Error(b.error);
  const window = { ...liveWindow(last + 300), start: START, end: last + 300, lastBin: last };
  const now = last + 400;
  return buildFiles({
    bundle: b.value,
    input,
    window,
    now,
    results: [],
    previous: null,
    refresh: false,
  });
}
