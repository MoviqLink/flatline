// TEST SUPPORT. Recorded-looking payloads of RIPE Atlas for any zones, and a fake `fetch` that
// serves them. Nothing here reaches a network. Every other source answers 404.
import type { FetchDeps } from "./http.ts";
import { liveWindow } from "./fetch-window.ts";

export const NOW = 1_796_300_000;
const PER_ZONE = 40;

export interface Dark {
  /** Share of the zone's probes that disconnect from `fromBin` (index in the window) onwards. */
  readonly share: number;
  readonly fromBin: number;
}

interface Probe {
  id: number;
  country_code: string;
  asn_v4: number;
  status: { name: string };
  latitude: number;
  longitude: number;
  is_anchor: boolean;
}

export function probesOf(zones: readonly string[]): Probe[] {
  return zones.flatMap((z, zi) =>
    Array.from({ length: PER_ZONE }, (_, i) => ({
      id: (zi + 1) * 1000 + i,
      country_code: z,
      asn_v4: 3000 + (i % 4),
      status: { name: "Connected" },
      latitude: 40 + zi + (i % 5) * 0.3,
      longitude: -3 + zi + (i % 7) * 0.3,
      is_anchor: false,
    })),
  );
}

export function connectionsOf(zones: readonly string[], now: number, dark: Record<string, Dark>) {
  const w = liveWindow(now);
  return zones.flatMap((z, zi) => {
    const d = dark[z];
    if (d === undefined) return [];
    const n = Math.round(PER_ZONE * d.share);
    return Array.from({ length: n }, (_, i) => ({
      prb_id: (zi + 1) * 1000 + i,
      event: "disconnect",
      timestamp: w.start + d.fromBin * 300 + 20 + i,
      asn: 3000 + (i % 4),
      controller: "ctr",
    }));
  });
}

const json = (body: unknown, status = 200): Response =>
  new Response(status === 200 ? JSON.stringify(body) : "no", { status });

export interface FakeOptions {
  readonly dark?: Record<string, Dark>;
  /** Hosts whose requests fail with a network error. */
  readonly down?: readonly string[];
  /** Zones whose probe list answers 404. */
  readonly noProbes?: readonly string[];
  /** Zones for which energy-charts publishes the load (one point every 15 minutes). */
  readonly grid?: readonly string[];
  readonly zones: readonly string[];
}

/** The energy-charts `public_power` answer: the load in MW every 15 minutes over the window. */
export function publicPower(now: number, dipFromBin: number | null): unknown {
  const w = liveWindow(now);
  const t = Array.from({ length: 32 }, (_, i) => w.start + i * 900);
  const load = t.map((_, i) => {
    const base = 28_000 + 4000 * Math.sin((i / 32) * Math.PI);
    return dipFromBin !== null && i * 3 >= dipFromBin ? Math.round(base * 0.55) : Math.round(base);
  });
  return { unix_seconds: t, production_types: [{ name: "Load", data: load }] };
}

export function fakeDeps(o: FakeOptions, now: number = NOW): FetchDeps & { calls: string[] } {
  const calls: string[] = [];
  const probes = probesOf(o.zones);
  const fakeFetch = (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    calls.push(url);
    const host = new URL(url).host;
    if (o.down?.includes(host) === true) return Promise.reject(new Error("down"));
    if (url.includes("/measurements/7000/"))
      return Promise.resolve(json(connectionsOf(o.zones, now, o.dark ?? {})));
    const grid = /\/public_power\?country=([a-z]{2})/.exec(url)?.[1]?.toUpperCase();
    if (grid !== undefined && o.grid?.includes(grid) === true) {
      const d = o.dark?.[grid];
      return Promise.resolve(json(publicPower(now, d === undefined ? null : d.fromBin)));
    }
    const cc = /country_code=([A-Z]{2})/.exec(url)?.[1];
    if (cc !== undefined && o.noProbes?.includes(cc) === true)
      return Promise.resolve(json({}, 404));
    if (cc !== undefined) {
      return Promise.resolve(
        json({ results: probes.filter((p) => p.country_code === cc), next: null }),
      );
    }
    return Promise.resolve(json({}, 404));
  };
  return {
    fetch: fakeFetch as typeof fetch,
    pause: () => Promise.resolve(),
    timeoutMs: 1000,
    calls,
  };
}
