/**
 * API_Client: reads the JSON API of a deployment through an injected transport.
 *
 * Wire shape (an assumption: the Worker does not exist yet): `GET <url>/api/zones` answers
 * `{ "zones": ZoneResult[] }`. Credit lines are the ones written in each result. Results that carry
 * `hindsight: true` are ignored, so a hindsight figure is never served as a live one.
 *
 * Any network error, any status outside 200 to 299 and any body of the wrong shape is the
 * unreachable state. A source that cannot be reached is not evidence of a quiet zone.
 */
import type { Lookup } from "@flatline/compact";
import type { ZoneResult } from "@flatline/engine";
import { RADIO_SETTINGS } from "./settings.ts";
import type { SourceClient, SourceState, Transport, TransportResponse } from "./source-client.ts";

const ZONES_PATH = "/api/zones";

/** The built-in `fetch`, with the timeout from the settings. A body that is not JSON is undefined. */
export const fetchTransport: Transport = async (url): Promise<TransportResponse> => {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(RADIO_SETTINGS.apiTimeoutSeconds.value * 1000),
  });
  const body: unknown = await res.json().catch(() => undefined);
  return { status: res.status, body };
};

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** The fields this client reads, checked at the trust boundary. */
function isZoneResult(x: unknown): x is ZoneResult {
  if (!isRecord(x) || typeof x["zone"] !== "string") return false;
  const episode = x["episode"];
  if (!isRecord(episode) || typeof episode["open"] !== "boolean") return false;
  const credits = x["creditLines"];
  return Array.isArray(credits) && credits.every((c) => typeof c === "string");
}

/** The live results of a body, or null when the body has the wrong shape. */
function readZones(body: unknown): ZoneResult[] | null {
  if (!isRecord(body) || !Array.isArray(body["zones"])) return null;
  const zones: unknown[] = body["zones"];
  if (!zones.every(isZoneResult)) return null;
  return zones.filter((z) => !z.hindsight);
}

function lookupOver(results: readonly ZoneResult[]): Lookup {
  const byZone = new Map(results.map((r) => [r.zone, r]));
  return {
    resultFor: (zone) => {
      const result = byZone.get(zone);
      return result === undefined ? null : { result, origin: "live" };
    },
    openZones: () => results.filter((r) => r.episode.open).map((r) => r.zone),
    creditLinesFor: (zone) => byZone.get(zone)?.creditLines ?? [],
  };
}

export class ApiClient implements SourceClient {
  private readonly url: string;
  private readonly transport: Transport;
  private readonly clock: () => number;
  private lastAnswerAt: number | null = null;
  private state: SourceState = { reachable: true };

  /** `clock` returns UTC epoch seconds. */
  constructor(url: string, transport: Transport, clock: () => number) {
    this.url = url;
    this.transport = transport;
    this.clock = clock;
  }

  async lookupFor(): Promise<Lookup> {
    const zones = await this.fetchZones();
    if (zones === null) {
      this.state = {
        reachable: false,
        lastAnswerAgeSeconds:
          this.lastAnswerAt === null ? null : Math.max(0, this.clock() - this.lastAnswerAt),
      };
      return lookupOver([]);
    }
    this.lastAnswerAt = this.clock();
    this.state = { reachable: true };
    return lookupOver(zones);
  }

  unreachable(): SourceState {
    return this.state;
  }

  private async fetchZones(): Promise<ZoneResult[] | null> {
    try {
      const res = await this.transport(this.url.replace(/\/+$/, "") + ZONES_PATH);
      if (res.status < 200 || res.status > 299) return null;
      return readZones(res.body);
    } catch {
      return null;
    }
  }
}
