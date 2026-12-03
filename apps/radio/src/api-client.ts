/**
 * API_Client: reads the small state file of the live reading through an injected transport.
 *
 * Wire shape: `GET <url>/api/v1/state.json` answers a `StateFile`, the file `npm run live:snapshot`
 * publishes (about 110 KB, 8 KB compressed). Nothing else is read: the live bundle is far too
 * heavy for a thin link. The body is accepted only through `validateStateFile`.
 *
 * A zone query relays the `line` the reading already published (`lineShort` for SHORT); the
 * gateway never rebuilds a line. OPEN lists the zones at watch or confirmed, as replay mode lists
 * the zones with an open episode. Credit lines come from `sources` in the file.
 *
 * One valid copy is kept in memory and asked for again when it is older than `stateRefreshSeconds`.
 * Any network error, any status outside 200 to 299, any body that fails validation and any
 * reading older than its own `staleAfterSeconds` is the unreachable state, with the age of the
 * reading when there is one. A source that cannot be reached is not evidence of a quiet zone, and
 * a stale reading is never written as a live line.
 */
import { validateStateFile } from "@flatline/catalog-types";
import type { StateFile } from "@flatline/catalog-types";
import type { Lookup } from "@flatline/compact";
import { RADIO_SETTINGS } from "./settings.ts";
import type { SourceClient, SourceState, Transport, TransportResponse } from "./source-client.ts";

const STATE_PATH = "/api/v1/state.json";

/** The built-in `fetch`, with the timeout from the settings. A body that is not JSON is undefined. */
export const fetchTransport: Transport = async (url): Promise<TransportResponse> => {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(RADIO_SETTINGS.apiTimeoutSeconds.value * 1000),
  });
  const body: unknown = await res.json().catch(() => undefined);
  return { status: res.status, body };
};

function lookupOver(file: StateFile): Lookup {
  const credits = [...new Set(Object.values(file.sources).map((s) => s.creditLine))];
  return {
    resultFor: () => null,
    publishedLines: (zone) => {
      if (!Object.hasOwn(file.zones, zone)) return null;
      const z = file.zones[zone];
      return z === undefined ? null : { line: z.line, lineShort: z.lineShort };
    },
    openZones: () =>
      Object.entries(file.zones)
        .filter(([, z]) => z.level === "watch" || z.level === "confirmed")
        .map(([zone]) => zone),
    creditLinesFor: (zone) => (Object.hasOwn(file.zones, zone) ? credits : []),
  };
}

const EMPTY: Lookup = { resultFor: () => null, openZones: () => [], creditLinesFor: () => [] };

export class ApiClient implements SourceClient {
  private readonly url: string;
  private readonly transport: Transport;
  private readonly clock: () => number;
  private file: StateFile | null = null;
  private fetchedAt = 0;
  private lastAnswerAt: number | null = null;
  private state: SourceState = { reachable: true };

  /** `clock` returns UTC epoch seconds. */
  constructor(url: string, transport: Transport, clock: () => number) {
    this.url = url;
    this.transport = transport;
    this.clock = clock;
  }

  async lookupFor(): Promise<Lookup> {
    const now = this.clock();
    if (this.file === null || now - this.fetchedAt >= RADIO_SETTINGS.stateRefreshSeconds.value) {
      const fresh = await this.fetchState();
      if (fresh === null) {
        this.file = null;
        return this.fail(now, null);
      }
      this.file = fresh;
      this.fetchedAt = now;
    }
    const generatedAt = Date.parse(this.file.reading.generatedAt) / 1000;
    if (Number.isNaN(generatedAt)) return this.fail(now, null);
    if (now - generatedAt > this.file.reading.staleAfterSeconds) {
      return this.fail(now, generatedAt);
    }
    this.lastAnswerAt = now;
    this.state = { reachable: true };
    return lookupOver(this.file);
  }

  unreachable(): SourceState {
    return this.state;
  }

  /** Unreachable; the age is that of the stale reading, else of the last good answer. */
  private fail(now: number, readingAt: number | null): Lookup {
    const since = readingAt ?? this.lastAnswerAt;
    this.state = {
      reachable: false,
      lastAnswerAgeSeconds: since === null ? null : Math.max(0, now - since),
    };
    return EMPTY;
  }

  private async fetchState(): Promise<StateFile | null> {
    try {
      const res = await this.transport(this.url.replace(/\/+$/, "") + STATE_PATH);
      if (res.status < 200 || res.status > 299) return null;
      const checked = validateStateFile(res.body);
      return checked.ok ? checked.value : null;
    } catch {
      return null;
    }
  }
}
