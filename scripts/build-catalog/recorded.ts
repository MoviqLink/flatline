// Every recorded event as a bundle: fixtures through the loaders of `npm run validate`, then the
// one function buildBundle, then the size budget. Reads through the FixtureFs it is given.
import type { CatalogEntry } from "@flatline/catalog-types";
import type { AttributionCounts, DetectorSettings } from "@flatline/engine";
import { readEvents } from "../validate/detector-inputs.ts";
import { discoverEvent } from "../validate/fixture-discovery.ts";
import type { FixtureFs } from "../validate/fixture-discovery.ts";
import { fit } from "./budget.ts";
import type { Fitted } from "./budget.ts";
import { buildBundle } from "./bundle.ts";
import { loadRecorded } from "./fixtures.ts";
import { entryOf, hoursAfterOnset } from "./index-file.ts";
import { eventName } from "./names.ts";
import { OWNER_URLS } from "./owners.ts";
import { readVerified, readZoneTimeZones, timeZonesFor } from "./reference.ts";

export interface BuiltEvent {
  readonly fitted: Fitted;
  readonly entry: CatalogEntry;
  readonly absentFiles: readonly string[];
}

export function buildRecorded(
  fs: FixtureFs,
  settings: DetectorSettings,
  counts: AttributionCounts,
): BuiltEvent[] {
  const table = readZoneTimeZones(fs);
  const verified = readVerified(fs);
  const out: BuiltEvent[] = [];
  for (const ev of readEvents(fs)) {
    const v = verified.get(ev.id);
    if (v === undefined) throw new Error(`event ${ev.id} is not in reference/onsets-verified.json`);
    const zoneTimeZones = timeZonesFor(ev.countries, table);
    const w = loadRecorded(fs, discoverEvent(fs, ev), ev.onset);
    const fitted = fit((stride) =>
      buildBundle({
        id: ev.id,
        kind: "recorded",
        name: eventName(ev.id, ev.onset, v.timeZone),
        timeZone: v.timeZone,
        zoneTimeZones,
        start: w.start,
        binCount: w.binCount,
        binStride: stride,
        zones: w.zones,
        devices: w.devices,
        settings,
        counts,
        creditLines: w.creditLines,
        account: v.account,
        missingWitnesses: w.missingWitnesses,
        ownerUrls: OWNER_URLS,
      }),
    );
    if (!fitted.ok) throw new Error(`${ev.id}: ${fitted.error}`);
    const hours = hoursAfterOnset(fitted.value.bundle, ev.onset, w.binCount);
    out.push({
      fitted: fitted.value,
      entry: entryOf(fitted.value.bundle, ev.countries, hours),
      absentFiles: w.absentFiles,
    });
  }
  return out;
}
