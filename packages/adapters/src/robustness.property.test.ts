import fc from "fast-check";
import { describe, it } from "vitest";
import { parseSignals } from "./ioda/adapter.js";
import { parseConnections, parseProbeArchive } from "./ripe-atlas/adapter.js";
import { parseCountryRoutingStats } from "./ripestat/adapter.js";
import {
  connectionLogArb,
  iodaResponseArb,
  prefixesOf,
  probeArchiveArb,
  ripestatResponseArb,
  smallZoneArb,
} from "./test-support/generators.js";
import type { AdapterResult, DeviceWitness, LevelWitness } from "./types.js";

const RUNS = { numRuns: 100 };

/** An AdapterResult is exactly one of success (witness + report) or failure (error). */
function assertAdapterResult(result: AdapterResult<DeviceWitness | LevelWitness>): void {
  if (typeof result !== "object" || result === null) throw new Error("not an object");
  if (result.ok === true) {
    if (!("witness" in result) || !("skipReport" in result)) throw new Error("bad success");
    if ("error" in result) throw new Error("success carries an error");
  } else if (result.ok === false) {
    if (!("error" in result)) throw new Error("bad failure");
    if ("witness" in result) throw new Error("failure carries a witness");
  } else {
    throw new Error("ok is not a boolean");
  }
}

function everyPrefixReturnsResult(
  text: string,
  run: (prefix: string) => AdapterResult<DeviceWitness | LevelWitness>,
): boolean {
  for (const prefix of prefixesOf(text)) assertAdapterResult(run(prefix));
  return true;
}

describe("Property 1: robustness on truncated and malformed input", () => {
  // Feature: witness-adapters, Property 1: Robustness on truncated and malformed input
  // **Validates: Requirements 3.2, 3.6, 10.1**
  it("parseProbeArchive returns an AdapterResult for every prefix", () => {
    fc.assert(
      fc.property(probeArchiveArb, (archive) =>
        everyPrefixReturnsResult(JSON.stringify(archive), (p) => parseProbeArchive(p)),
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 1: Robustness on truncated and malformed input
  // **Validates: Requirements 3.2, 3.6, 10.1**
  it("parseConnections returns an AdapterResult for every prefix", () => {
    fc.assert(
      fc.property(probeArchiveArb, connectionLogArb, (archive, log) => {
        const parsed = parseProbeArchive(archive);
        if (!parsed.ok) throw new Error("valid archive was rejected");
        return everyPrefixReturnsResult(JSON.stringify(log), (p) =>
          parseConnections(p, parsed.witness),
        );
      }),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 1: Robustness on truncated and malformed input
  // **Validates: Requirements 3.2, 3.6, 10.1**
  it("parseSignals returns an AdapterResult for every prefix", () => {
    fc.assert(
      fc.property(iodaResponseArb, smallZoneArb, (response, zone) =>
        everyPrefixReturnsResult(JSON.stringify(response), (p) => parseSignals(p, zone)),
      ),
      RUNS,
    );
  });

  // Feature: witness-adapters, Property 1: Robustness on truncated and malformed input
  // **Validates: Requirements 3.2, 3.6, 10.1**
  it("parseCountryRoutingStats returns an AdapterResult for every prefix", () => {
    fc.assert(
      fc.property(ripestatResponseArb, smallZoneArb, (response, zone) =>
        everyPrefixReturnsResult(JSON.stringify(response), (p) =>
          parseCountryRoutingStats(p, zone),
        ),
      ),
      RUNS,
    );
  });
});
