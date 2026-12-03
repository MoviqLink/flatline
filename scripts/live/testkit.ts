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
  status: { id: number; name: string; since: string };
  geometry: { type: "Point"; coordinates: [number, number] };
  is_anchor: boolean;
}

export function probesOf(zones: readonly string[]): Probe[] {
  return zones.flatMap((z, zi) =>
    Array.from({ length: PER_ZONE }, (_, i) => ({
      id: (zi + 1) * 1000 + i,
      country_code: z,
      asn_v4: 3000 + (i % 4),
      status: { id: 1, name: "Connected", since: "2026-11-30T08:00:00Z" },
      geometry: {
        type: "Point" as const,
        coordinates: [-3 + zi + (i % 7) * 0.3, 40 + zi + (i % 5) * 0.3] as [number, number],
      },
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
  /** Red Eléctrica: its JSON:API reply, or a reply of a shape nobody reads. */
  readonly ree?: "ok" | "unreadable";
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

/** The Red Eléctrica reply in its real shape: every 300 s over the window, in Madrid winter time. */
export function reeReply(now: number): unknown {
  const w = liveWindow(now);
  const at = (t: number): string =>
    new Date((t + 3600) * 1000).toISOString().slice(0, 19) + ".000+01:00";
  const times = Array.from({ length: 97 }, (_, i) => w.start + i * 300);
  const part = (title: string, base: number): unknown => ({
    type: title,
    id: "1",
    attributes: {
      title,
      "last-update": "2026-12-03T04:42:05.000+01:00",
      values: times.map((t, i) => ({ value: base + (i % 9) * 10, percentage: 1, datetime: at(t) })),
    },
  });
  return {
    data: {
      type: "Demanda nacional en tiempo real",
      id: "dem15",
      attributes: { title: "Demanda", "last-update": "2026-12-03T04:42:05.000+01:00" },
    },
    included: [
      part("Real", 25_100),
      part("Prevista", 25_300),
      part("Programada", 25_200),
      part("Programada total", 1),
    ],
  };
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
    if (host === "apidatos.ree.es" && o.ree !== undefined)
      return Promise.resolve(json(o.ree === "ok" ? reeReply(now) : { unexpected: true }));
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
