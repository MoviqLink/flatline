// Grid figures read from the operator itself, where it publishes them openly and docs/SOURCES.md
// holds its terms: RTE through ODRE (France) and Elexon (Great Britain). Each answer is reshaped
// (operator-reshape.ts) and stored under the path a grid zone is read from, so the detector and
// the generation mix read it as they read any grid zone. An operator that does not answer gives
// no file, and its zone is asked from energy-charts like any other, where that source serves it.
import { getJson } from "./http.ts";
import type { FetchDeps, SourceResult } from "./http.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { OPERATOR_ZONE, RTE_FIELDS, RTE_OPTIONAL } from "./operator-reshape.ts";
import { operatorOf, reshapeElexon, reshapeRte } from "./operator-reshape.ts";
import type { PublicPower } from "./operator-reshape.ts";
import { ELEXON_FREQUENCY_PATH } from "./electricity-frequency.ts";
import { RTE_CONTEXT_FIELDS } from "./rte-context.ts";
import { publicPowerPath } from "./to-state-generation.ts";

const ODRE =
  "https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-national-tr/records";
const BMRS = "https://data.elexon.co.uk/bmrs/api/v1";
const UNREADABLE = "its reply could not be read";

const stamp = (t: number): string => new Date(t * 1000).toISOString().slice(0, 19) + "Z";

/** France: the rows of the window, at most 33 of them (one every 15 minutes). */
export function rteUrl(w: LiveWindow): string {
  const where = `date_heure >= date'${stamp(w.start)}' and date_heure <= date'${stamp(w.end)}'`;
  const fields = [...RTE_FIELDS, ...RTE_OPTIONAL].map(([f]) => f);
  const select = ["date_heure", ...fields, ...RTE_CONTEXT_FIELDS].join(",");
  return `${ODRE}?select=${select}&where=${encodeURIComponent(where)}&order_by=date_heure&limit=100`;
}

/** Great Britain: generation by fuel type, every five minutes. */
export const elexonMixUrl = (w: LiveWindow): string =>
  `${BMRS}/generation/outturn/summary?startTime=${stamp(w.start)}&endTime=${stamp(w.end)}&includeNegativeGeneration=true&format=json`;

/** Great Britain: the demand, every five minutes. */
export const elexonDemandUrl = (w: LiveWindow): string =>
  `${BMRS}/generation/outturn?from=${stamp(w.start)}&to=${stamp(w.end)}&format=json`;

const none = (id: string, note: string | null): SourceResult => ({
  id,
  answered: false,
  files: {},
  note,
});

function held(id: string, body: PublicPower): SourceResult {
  if (body.unix_seconds.length === 0) return none(id, UNREADABLE);
  const path = publicPowerPath(OPERATOR_ZONE[id] as string);
  return { id, answered: true, files: { [path]: body }, note: null };
}

export async function fetchRte(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult> {
  const id = "rte";
  if (!zones.includes(OPERATOR_ZONE[id] as string)) return none(id, null);
  const got = await getJson(deps, rteUrl(window));
  return got.ok ? held(id, reshapeRte(got.body)) : none(id, `demand and generation: ${got.reason}`);
}

export async function fetchElexon(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult> {
  const id = "elexon";
  if (!zones.includes(OPERATOR_ZONE[id] as string)) return none(id, null);
  const start = stamp(window.end - 1800);
  const freq = getJson(
    deps,
    `${BMRS}/system/frequency?from=${start}&to=${stamp(window.end)}&format=json`,
  );
  const [mix, demand] = await Promise.all([
    getJson(deps, elexonMixUrl(window)),
    getJson(deps, elexonDemandUrl(window)),
  ]);
  let result: SourceResult;
  if (!mix.ok) result = none(id, `generation: ${mix.reason}`);
  else if (!demand.ok) result = none(id, `demand: ${demand.reason}`);
  else result = held(id, reshapeElexon(mix.body, demand.body));
  const measured = await freq;
  return measured.ok
    ? { ...result, files: { ...result.files, [ELEXON_FREQUENCY_PATH]: measured.body } }
    : result;
}

/** Zone to the operator whose answer of this reading holds its figures. */
export function operatorFeeds(results: readonly SourceResult[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of results) {
    const zone = OPERATOR_ZONE[r.id];
    if (zone === undefined || !r.answered) continue;
    if (operatorOf(r.files[publicPowerPath(zone)])?.id === r.id) out[zone] = r.id;
  }
  return out;
}
