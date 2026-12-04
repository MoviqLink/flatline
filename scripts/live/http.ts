import type { PowerSeries } from "./power-comparison.ts";

// One GET with a timeout. It never throws: a failure is a value, so that one source failing
// cannot stop the others. The caller passes `fetch` and `pause`; this file calls no global.
export interface FetchDeps {
  readonly fetch: typeof globalThis.fetch;
  readonly pause: (ms: number) => Promise<void>;
  readonly timeoutMs: number;
  readonly externalPower?: (
    zones: readonly string[],
    now: number,
  ) => Promise<readonly PowerSeries[]>;
  readonly cachedPublicPower?: () => Readonly<Record<string, unknown>>;
  readonly retainTerritorySource?: (url: string, body: unknown) => void;
}

export type Got =
  | { readonly ok: true; readonly body: unknown }
  | { readonly ok: false; readonly reason: string; readonly status?: number };

export interface PublicDeviceSite {
  readonly station: string;
  readonly zone: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly lastReportAt: number;
}

/** What one source gave: the payloads, under the fixture path the loaders read, and a note. */
export interface SourceResult {
  /** Registry id of the witness. */
  readonly id: string;
  /** True when at least one request of this source was answered. */
  readonly answered: boolean;
  readonly files: Readonly<Record<string, unknown>>;
  /** What failed, in words; null when nothing did. */
  readonly note: string | null;
  /** Zones the source has no data for, with the reason: not a failure. */
  readonly absent?: Readonly<Record<string, string>>;
  /** Set by a source that is counted and not weighed (sources-devices.ts). */
  readonly counts?: LiveCounts;
}

/** How many devices report now, and how many are expected. */
export interface Tally {
  readonly newest?: number;
  readonly reported: number;
  readonly expected: number;
}

/** A family of devices counted outside the engine: the detector never sees it. */
export interface LiveCounts {
  /** Family id of the witness registry. */
  readonly family: string;
  /** Per watched zone; empty when the source gives no country. */
  readonly byZone: Readonly<Record<string, Tally>>;
  /** Over everything counted: the watch list, or the world when there is no zone. */
  readonly total: Tally;
  /** UTC epoch seconds of the newest observation counted. */
  readonly observedAt: number;
  /** The counting rule, in words, for the reader. */
  readonly rule: string;
  readonly publicSites?: readonly PublicDeviceSite[];
}

/** What a request may ask of the collector beyond the plain fetch. */
export interface TakeOptions {
  /** Reshapes the body before it is stored. */
  readonly reshape?: (body: unknown) => unknown;
  /** HTTP statuses that mean "no data for this label", not a failure. */
  readonly absentStatuses?: readonly number[];
}

export async function getJson(deps: FetchDeps, url: string): Promise<Got> {
  try {
    const res = await deps.fetch(url, {
      signal: AbortSignal.timeout(deps.timeoutMs),
      headers: { "user-agent": "flatline-observatory (open observatory, non-commercial)" },
    });
    if (res.status < 200 || res.status > 299)
      return { ok: false, reason: `HTTP ${String(res.status)}`, status: res.status };
    const body: unknown = JSON.parse(await res.text());
    try {
      deps.retainTerritorySource?.(url, body);
    } catch {
      // A failure in the optional capture leaves the source reply available to the collector.
    }
    return { ok: true, body };
  } catch (e) {
    const name = (e as { name?: unknown } | null)?.name;
    return {
      ok: false,
      reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network error",
    };
  }
}

/** Collects payloads and failures of one source. */
export class Collector {
  readonly files: Record<string, unknown> = {};
  private okCount = 0;
  private readonly failures: string[] = [];
  private readonly absent: Record<string, string> = {};
  readonly id: string;
  constructor(id: string) {
    this.id = id;
  }

  async take(
    deps: FetchDeps,
    url: string,
    path: string,
    label: string,
    opts: TakeOptions = {},
  ): Promise<void> {
    const got = await getJson(deps, url);
    if (got.ok) {
      this.files[path] = opts.reshape === undefined ? got.body : opts.reshape(got.body);
      this.okCount += 1;
    } else if (got.status !== undefined && opts.absentStatuses?.includes(got.status) === true) {
      this.absent[label] =
        this.id + " has no data for this zone (HTTP " + String(got.status) + ").";
    } else this.failures.push(`${label}: ${got.reason}`);
  }

  result(): SourceResult {
    const note = this.failures.length === 0 ? null : this.failures.join("; ");
    const base = { id: this.id, answered: this.okCount > 0, files: this.files, note };
    return Object.keys(this.absent).length === 0 ? base : { ...base, absent: this.absent };
  }
}
