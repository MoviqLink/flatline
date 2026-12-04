import type { PowerSeries } from "./power-comparison.ts";
// The files of one reading, as text, from a built bundle. Pure: same bundle, same input, same
// `now` give the same bytes. The restricted-value check runs here, before anything is written.
import type { ReplayBundle, StateFile } from "@flatline/catalog-types";
import { validateStateFile } from "@flatline/catalog-types";
import { buildBundle } from "../build-catalog/bundle.ts";
import { serialise } from "../build-catalog/budget.ts";
import type { BuildInput, Built } from "../build-catalog/types.ts";
import type { LiveWindow } from "./fetch-window.ts";
import type { SourceResult } from "./http.ts";
import { litePages } from "./lite-pages.ts";
import { findLeak, findRestricted, restrictedValues, scaledRestricted } from "./no-raw.ts";
import { fitLive } from "./thin-bundle.ts";
import type { InstalledPower } from "./electricity-types.ts";
import { toState } from "./to-state.ts";

export interface FilesArgs {
  readonly bundle: ReplayBundle;
  readonly input: BuildInput;
  readonly window: LiveWindow;
  readonly now: number;
  readonly results: readonly SourceResult[];
  readonly externalPower?: readonly PowerSeries[];
  readonly distributorOutages?: StateFile["distributorOutages"];
  readonly installed?: Readonly<Record<string, InstalledPower>>;
  readonly previous: StateFile | null;
  readonly refresh: boolean;
}

export function buildFiles(a: FilesArgs): Built<{ files: Map<string, string>; stride: number }> {
  const first = render(a);
  if (!first.ok) return first;
  const restricted = restrictedValues(a.input);
  if (findRestricted(first.value.files, restricted) === null) return first;
  // A match: build again with every IODA level value scaled. Only the comparison is kept.
  const input = scaledRestricted(a.input);
  const bundle = buildBundle(input);
  const second = bundle.ok ? render({ ...a, bundle: bundle.value, input }) : bundle;
  const leak = findLeak(first.value.files, second.ok ? second.value.files : null, restricted);
  if (leak !== null)
    return { ok: false, error: `a raw value of a witness that may not be stored is in ${leak}` };
  return first;
}

function render(a: FilesArgs): Built<{ files: Map<string, string>; stride: number }> {
  const state = {
    ...toState(a),
    ...(a.distributorOutages === undefined || Object.keys(a.distributorOutages).length === 0
      ? {}
      : { distributorOutages: a.distributorOutages }),
  };
  const checked = validateStateFile(JSON.parse(JSON.stringify(state)));
  if (!checked.ok) return { ok: false, error: `state file invalid at ${checked.path}` };
  const fit = fitLive(a.bundle);
  if (!fit.ok) return fit;
  const files = new Map<string, string>();
  files.set("live/state.json", fit.text);
  files.set("api/v1/state.json", serialise(state));
  for (const [zone, z] of Object.entries(state.zones)) {
    if (z.line !== null) files.set(`api/v1/line/${zone}.txt`, `${z.line}\n`);
    if (z.lineShort !== null) files.set(`api/v1/line/${zone}.short.txt`, `${z.lineShort}\n`);
  }
  for (const [name, html] of Object.entries(litePages(state, a.refresh)))
    files.set(`lite/${name}`, html);
  for (const [name, html] of Object.entries(litePages(state, a.refresh, "es")))
    files.set(`lite/es/${name}`, html);
  return { ok: true, value: { files, stride: fit.stride } };
}
