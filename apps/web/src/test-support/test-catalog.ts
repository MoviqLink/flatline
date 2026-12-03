// TEST DATA. Catalogue index of the two Test_Bundle variants, for page tests. Never shipped.
import type { CatalogEntry, CatalogIndex, ReplayBundle } from "@flatline/catalog-types";
import { iberiaTestBundle } from "./iberia-test-bundle.js";
import { iberiaTestBundleSimulation } from "./iberia-test-bundle.simulation.js";

function entryOf(id: string, file: string, b: ReplayBundle): CatalogEntry {
  return {
    id,
    name: b.name,
    kind: b.kind,
    // Affected zones only: the countries of reference/events.json for this event.
    zones: ["ES", "PT"],
    zoneTimeZones: { ES: "Europe/Madrid", PT: "Europe/Lisbon" },
    bundlePath: file,
    assumedOnsetUtc: b.verifiedAccount.assumedOnsetUtc,
    verifiedOnsetUtc: b.verifiedAccount.verifiedOnsetUtc,
    timeZone: b.timeZone,
    verdict: b.verifiedAccount.verdict,
    missingWitnesses: b.missingWitnesses,
    // The recorded fixtures reach 3 h after the onset; the simulation reaches 13 h.
    hoursAfterOnset: b.kind === "simulation" ? 13 : 3,
  };
}

export const testCatalog: CatalogIndex = {
  generatedBy: {
    script: "hand-written test data (apps/web/src/test-support/test-catalog.ts)",
    inputs: ["reference/events.json", "reference/onsets-verified.json"],
    generatedAt: "2025-12-02T11:13:03Z",
  },
  events: [
    entryOf("iberia-test", "iberia-test.json", iberiaTestBundle),
    entryOf("iberia-test-simulation", "iberia-test-simulation.json", iberiaTestBundleSimulation),
  ],
};
