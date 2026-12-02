import fc from "fast-check";
import { describe, it } from "vitest";
import { parseFrequency, parsePublicPower } from "./energy-charts/adapter.js";
import { parseSignals } from "./ioda/adapter.js";
import { parseDemand } from "./ree/adapter.js";
import { parseConnections, parseProbeArchive } from "./ripe-atlas/adapter.js";
import { parseCountryRoutingStats } from "./ripestat/adapter.js";
import { parseSensorArchive, parseSensorLive } from "./sensor-community/adapter.js";
import {
  demandTextArb,
  frequencyTextArb,
  publicPowerTextArb,
  sensorArchiveTextsArb,
  sensorLiveTextArb,
  wsprArchiveTextsArb,
  wsprLiveTextArb,
} from "./test-support/payload.generators.js";
import {
  connectionLogArb,
  iodaResponseArb,
  prefixesOf,
  probeArchiveArb,
  ripestatResponseArb,
  smallZoneArb,
} from "./test-support/generators.js";
import type { AdapterResult, DeviceWitness, HeartbeatWitness, LevelWitness } from "./types.js";
import { parseWsprArchive, parseWsprLive } from "./wspr/adapter.js";

const RUNS = { numRuns: 100 };

type AnyWitness = DeviceWitness | LevelWitness | HeartbeatWitness;

/** An AdapterResult is exactly one of success (witness + report) or failure (error). */
function assertAdapterResult(result: AdapterResult<AnyWitness>): void {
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
  run: (prefix: string) => AdapterResult<AnyWitness>,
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

/**
 * One hand-written valid payload per field-witness parser. A parser with two
 * inputs gets every prefix of each input in turn while the other stays whole.
 */
const FIELD_PARSERS: readonly {
  name: string;
  texts: readonly string[];
  run: (texts: readonly string[]) => AdapterResult<AnyWitness>;
}[] = [
  {
    name: "parseSensorArchive",
    texts: [
      JSON.stringify([
        { sensor_id: 1, location: 10, lat: 40.4, lon: -3.7, country: "ES", region: "ES-MD" },
        { sensor_id: 2, location: 10, lat: 40.4, lon: -3.7, country: "ES", region: null },
      ]),
      JSON.stringify([
        { sensor_id: 1, timestamp: 1_745_000_000 },
        { sensor_id: 2, timestamp: 1_745_000_300 },
      ]),
    ],
    run: ([a, b]) => parseSensorArchive(a, b),
  },
  {
    name: "parseSensorLive",
    texts: [
      JSON.stringify([
        { location: { id: 10, country: "ES" }, timestamp: "2025-04-28 10:30:00" },
        { location: { id: 11, country: "PT" }, timestamp: "2025-04-28 10:31:00" },
      ]),
    ],
    run: ([a]) => parseSensorLive(a),
  },
  {
    name: "parseWsprArchive",
    texts: [
      JSON.stringify([
        { rx: "EA1ABC", loc: "IN80", country: "ES", region: null },
        { rx: "ea8xyz", loc: "IL18", country: "ES", region: "ES-CN" },
      ]),
      JSON.stringify([
        { rx: "EA1ABC", timestamp: 1_745_000_000, spots: 4 },
        { rx: "EA8XYZ", timestamp: 1_745_000_120, spots: 2 },
      ]),
    ],
    run: ([a, b]) => parseWsprArchive(a, b),
  },
  {
    name: "parseWsprLive",
    texts: [
      JSON.stringify({
        meta: [
          { name: "t", type: "DateTime" },
          { name: "rx_sign", type: "String" },
          { name: "loc", type: "String" },
          { name: "n", type: "UInt64" },
        ],
        data: [
          ["2025-04-28 10:30:00", "EA1ABC", "IN80", 3],
          ["2025-04-28 10:32:00", "EA1ABC", "IN80", 1],
        ],
        rows: 2,
      }),
    ],
    run: ([a]) => parseWsprLive(a, "ES"),
  },
  {
    name: "parsePublicPower",
    texts: [
      JSON.stringify({
        unix_seconds: [1_745_000_000, 1_745_000_900, 1_745_001_800],
        production_types: [
          { name: "Load", data: [30000, 29000, null] },
          { name: "Solar", data: [12000.5, 11000, 10000] },
        ],
      }),
    ],
    run: ([a]) => parsePublicPower(a, "ES"),
  },
  {
    name: "parseFrequency",
    texts: [
      JSON.stringify({
        unix_seconds: [1_745_000_000, 1_745_000_001, 1_745_000_002],
        data: [50.01, 49.98, null],
      }),
    ],
    run: ([a]) => parseFrequency(a, "ES"),
  },
  {
    name: "parseDemand",
    texts: [
      JSON.stringify({
        lastUpdate: "2025-04-28T12:00:00+02:00",
        values: [
          { timestamp: 1_745_000_000, real: 30000, forecast: 30100, scheduled: 30050 },
          { timestamp: 1_745_000_600, real: null, forecast: 29900 },
        ],
      }),
    ],
    run: ([a]) => parseDemand(a, "ES"),
  },
];

describe("Robustness of the field-witness parsers on truncated input", () => {
  // Feature: field-witnesses, task 7.2: parser table
  // **Validates: Requirements 2.4, 12.4, 12.11, 14.2, 14.4**
  for (const parser of FIELD_PARSERS) {
    it(`${parser.name} returns an AdapterResult for every prefix of its payload`, () => {
      parser.texts.forEach((text, index) => {
        everyPrefixReturnsResult(text, (prefix) =>
          parser.run(parser.texts.map((t, i) => (i === index ? prefix : t))),
        );
      });
    });
  }
});

/** Every prefix returns an AdapterResult, and every success has read = kept + skipped. */
function everyPrefixKeepsAccounting(
  texts: readonly string[],
  run: (texts: readonly string[]) => AdapterResult<AnyWitness>,
): boolean {
  const check = (result: AdapterResult<AnyWitness>): void => {
    assertAdapterResult(result);
    if (result.ok) {
      const { read, kept, skipped } = result.skipReport;
      if (read !== kept + skipped)
        throw new Error(`read ${read} != kept ${kept} + skipped ${skipped}`);
    }
  };
  // The whole payload is valid, so it must parse.
  const whole = run(texts);
  check(whole);
  if (!whole.ok) throw new Error(`valid payload rejected: ${whole.error.message}`);
  texts.forEach((text, index) => {
    for (const prefix of prefixesOf(text)) {
      check(run(texts.map((t, i) => (i === index ? prefix : t))));
    }
  });
  return true;
}

describe("Property 4: robustness of the field-witness parsers on generated payloads", () => {
  const cases: readonly {
    name: string;
    arb: fc.Arbitrary<readonly string[]>;
    run: (texts: readonly string[]) => AdapterResult<AnyWitness>;
  }[] = [
    {
      name: "parseSensorArchive",
      arb: sensorArchiveTextsArb,
      run: ([a = "", b = ""]) => parseSensorArchive(a, b),
    },
    {
      name: "parseSensorLive",
      arb: sensorLiveTextArb.map((t) => [t]),
      run: ([a = ""]) => parseSensorLive(a),
    },
    {
      name: "parseWsprArchive",
      arb: wsprArchiveTextsArb,
      run: ([a = "", b = ""]) => parseWsprArchive(a, b),
    },
    {
      name: "parseWsprLive",
      arb: wsprLiveTextArb.map((t) => [t]),
      run: ([a = ""]) => parseWsprLive(a, "ES"),
    },
    {
      name: "parsePublicPower",
      arb: publicPowerTextArb.map((t) => [t]),
      run: ([a = ""]) => parsePublicPower(a, "ES"),
    },
    {
      name: "parseFrequency",
      arb: frequencyTextArb.map((t) => [t]),
      run: ([a = ""]) => parseFrequency(a, "ES"),
    },
    {
      name: "parseDemand",
      arb: demandTextArb.map((t) => [t]),
      run: ([a = ""]) => parseDemand(a, "ES"),
    },
  ];

  for (const { name, arb, run } of cases) {
    // Feature: field-witnesses, Property 4: Robustness on truncated and malformed input
    // **Validates: Requirements 2.4, 2.5, 2.6, 12.4, 12.5**
    it(`${name} returns an AdapterResult for every prefix and keeps read = kept + skipped`, () => {
      fc.assert(
        fc.property(arb, (texts) => everyPrefixKeepsAccounting(texts, run)),
        RUNS,
      );
    });
  }
});
