// What the catalogue reads from reference/: the time zone of each zone and the verified account
// of each event, quote included. A zone with no time zone stops the build with its code.
import type { VerifiedAccount } from "@flatline/catalog-types";
import type { FixtureFs } from "../validate/fixture-discovery.ts";

export interface VerifiedEvent {
  readonly id: string;
  readonly timeZone: string;
  readonly account: VerifiedAccount;
}

const iso = (s: string | null | undefined): string | null =>
  s === null || s === undefined
    ? null
    : new Date(Date.parse(s)).toISOString().replace(".000Z", "Z");

export function readZoneTimeZones(fs: FixtureFs): Record<string, string> {
  return (fs.readJson("reference/zone-time-zones.json") as { zones: Record<string, string> }).zones;
}

/** One IANA name per zone, or an error that names the first zone without one. */
export function timeZonesFor(
  zones: readonly string[],
  table: Readonly<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const z of zones) {
    const tz = table[z];
    if (tz === undefined)
      throw new Error(`zone ${z} has no time zone in reference/zone-time-zones.json`);
    out[z] = tz;
  }
  return out;
}

export function readVerified(fs: FixtureFs): Map<string, VerifiedEvent> {
  const raw = fs.readJson("reference/onsets-verified.json") as {
    events: Record<string, string | null>[];
  };
  return new Map(
    raw.events.map((e) => {
      const id = e["id"] as string;
      const account: VerifiedAccount = {
        verdict: e["verdict"] as VerifiedAccount["verdict"],
        sourceGrade: (e["sourceGrade"] ?? null) as VerifiedAccount["sourceGrade"],
        sourceUrl: e["sourceUrl"] ?? null,
        quote: e["quote"] ?? null,
        localTime: e["localTime"] ?? null,
        verifiedOnsetUtc: iso(e["verifiedOnsetUtc"]),
        assumedOnsetUtc: iso(e["assumedOnsetUtc"]) as string,
      };
      return [id, { id, timeZone: e["timeZone"] as string, account }];
    }),
  );
}
