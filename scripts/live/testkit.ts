// TEST SUPPORT. Recorded-looking payloads of RIPE Atlas for any zones, and a fake `fetch` that
// serves them. Nothing here reaches a network. Every other source answers 404.
import type { FetchDeps } from "./http.ts";
import { liveWindow } from "./fetch-window.ts";
import { deviceReply } from "./testkit-devices.ts";
import { operatorReply, publicPower, reeReply } from "./testkit-grid.ts";

export { publicPower, reeReply };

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
  /** RTE and Elexon: their replies, whole or with the newest rows still being filled. */
  readonly operators?: "ok" | "filling";
  /** Red Eléctrica: its JSON:API reply, or a reply of a shape nobody reads. */
  readonly ree?: "ok" | "unreadable";
  readonly zones: readonly string[];
}

export function fakeDeps(o: FakeOptions, now: number = NOW): FetchDeps & { calls: string[] } {
  const calls: string[] = [];
  const probes = probesOf(o.zones);
  const fakeFetch = (input: string | URL | Request): Promise<Response> => {
    const url = String(input);
    calls.push(url);
    const host = new URL(url).host;
    if (o.down?.includes(host) === true) return Promise.reject(new Error("down"));
    const counted = deviceReply(url, o.zones, now);
    if (counted !== null) return Promise.resolve(json(counted));
    const own = o.operators === undefined ? null : operatorReply(url, now, o.operators !== "ok");
    if (own !== null) return Promise.resolve(json(own));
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
