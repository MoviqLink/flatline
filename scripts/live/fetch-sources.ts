// Every source of the live reading, each with a timeout, each failing alone. A source that does
// not answer gives no payload and is named by `buildBundle` as a missing witness. Air sensors and
// radio receivers give counts and no payload: the detector does not weigh them here. Nothing from
// an earlier snapshot is carried into this one.
import type { FetchDeps, SourceResult } from "./http.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { fetchAtlas } from "./sources-atlas.ts";
import { fetchSensors } from "./sources-devices.ts";
import { fetchMetar, fetchOpenSenseMap } from "./supplementary-device-sources.ts";
import { fetchRadioWithZones } from "./sources-radio-zones.ts";
import { fetchEnergyCharts, fetchRee } from "./sources-grid.ts";
import { fetchIodaAndRipestat } from "./sources-ioda.ts";
import { fetchElexon, fetchRte, operatorFeeds } from "./sources-operators.ts";

export const SOURCE_TIMEOUT_MS = 60_000;

async function alone(
  id: string,
  run: () => Promise<SourceResult | SourceResult[]>,
): Promise<SourceResult[]> {
  try {
    const r = await run();
    return Array.isArray(r) ? r : [r];
  } catch (e) {
    const note = e instanceof Error ? e.message : "unexpected error";
    return [{ id, answered: false, files: {}, note }];
  }
}

interface SourceOptions {
  readonly rotatePower?: boolean;
  readonly supplementaryDevices?: boolean;
}

export async function fetchSources(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
  options: SourceOptions = {},
): Promise<SourceResult[]> {
  // The operators are asked first: a zone whose own operator answered is not asked from
  // energy-charts; one whose operator did not answer is, as before.
  const operators = Promise.all([
    alone("rte", () => fetchRte(deps, zones, window)),
    alone("elexon", () => fetchElexon(deps, zones, window)),
  ]).then((r) => r.flat());
  const others = async (): Promise<string[]> => {
    const fed = operatorFeeds(await operators);
    return zones.filter((z) => fed[z] === undefined);
  };
  const charts = async (): Promise<SourceResult> => {
    if (!deps.cachedPublicPower)
      return fetchEnergyCharts(deps, others(), window, zones, options.rotatePower);
    // The local service collects national replies on its rate-limited schedule. A
    // country already answered by its operator still takes that direct reply.
    const frequency = await fetchEnergyCharts(deps, [], window, zones);
    const allowed = await others();
    const cached = Object.fromEntries(
      Object.entries(deps.cachedPublicPower()).filter(([path]) =>
        allowed.some((country) => path.endsWith("." + country.toLowerCase() + ".json")),
      ),
    );
    return {
      ...frequency,
      answered: frequency.answered || Object.keys(cached).length > 0,
      files: { ...frequency.files, ...cached },
    };
  };
  const parts = await Promise.all([
    alone("ripe-atlas", () => fetchAtlas(deps, zones, window)),
    alone("ioda", () => fetchIodaAndRipestat(deps, zones, window)),
    alone("energy-charts", charts),
    alone("ree", () => fetchRee(deps, zones, window)),
    operators,
    alone("sensor-community", () => fetchSensors(deps, zones, window)),
    alone("wspr", () => fetchRadioWithZones(deps, window, zones)),
    ...(options.supplementaryDevices
      ? [
          alone("awc-metar", () => fetchMetar(deps, zones, window)),
          alone("opensensemap", () => fetchOpenSenseMap(deps, zones, window)),
        ]
      : []),
  ]);
  return parts.flat();
}

/** All payloads of the sources that answered, by fixture path. */
export function filesOf(results: readonly SourceResult[]): Record<string, unknown> {
  return Object.assign({}, ...results.filter((r) => r.answered).map((r) => r.files)) as Record<
    string,
    unknown
  >;
}
