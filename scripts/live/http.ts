// One GET with a timeout. It never throws: a failure is a value, so that one source failing
// cannot stop the others. The caller passes `fetch` and `pause`; this file calls no global.
export interface FetchDeps {
  readonly fetch: typeof globalThis.fetch;
  readonly pause: (ms: number) => Promise<void>;
  readonly timeoutMs: number;
}

export type Got =
  { readonly ok: true; readonly body: unknown } | { readonly ok: false; readonly reason: string };

/** What one source gave: the payloads, under the fixture path the loaders read, and a note. */
export interface SourceResult {
  /** Registry id of the witness. */
  readonly id: string;
  /** True when at least one request of this source was answered. */
  readonly answered: boolean;
  readonly files: Readonly<Record<string, unknown>>;
  /** What failed, in words; null when nothing did. */
  readonly note: string | null;
}

export async function getJson(deps: FetchDeps, url: string): Promise<Got> {
  try {
    const res = await deps.fetch(url, {
      signal: AbortSignal.timeout(deps.timeoutMs),
      headers: { "user-agent": "flatline-observatory (open observatory, non-commercial)" },
    });
    if (res.status < 200 || res.status > 299)
      return { ok: false, reason: `HTTP ${String(res.status)}` };
    return { ok: true, body: JSON.parse(await res.text()) as unknown };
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
  readonly id: string;
  constructor(id: string) {
    this.id = id;
  }

  async take(deps: FetchDeps, url: string, path: string, label: string): Promise<void> {
    const got = await getJson(deps, url);
    if (got.ok) {
      this.files[path] = got.body;
      this.okCount += 1;
    } else this.failures.push(`${label}: ${got.reason}`);
  }

  result(): SourceResult {
    const note = this.failures.length === 0 ? null : this.failures.join("; ");
    return { id: this.id, answered: this.okCount > 0, files: this.files, note };
  }
}
