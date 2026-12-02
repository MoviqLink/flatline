import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRepoRoot } from "./repo-root.ts";
import { DEFAULT_TOOLS } from "./server.ts";
import { connectHarness } from "./test-support/harness.ts";
import type { TestHarness } from "./test-support/harness.ts";

// Requirements 4.11 and 9.9: no answer carries a local path, and no `window` answer carries
// a device identifier, a call sign, a coordinate or a raw source series.

const root = resolveRepoRoot();

interface EventEntry {
  id: string;
  countries: string[];
}

const events = JSON.parse(
  readFileSync(join(root, "reference/events.json"), "utf8"),
) as EventEntry[];

const ALL_WITNESSES = [
  "ripe-atlas",
  "sensor-community",
  "wspr",
  "ioda",
  "ripestat",
  "energy-charts",
  "ree",
];

/** Keys that exist in raw payloads and must never be echoed back. */
const FORBIDDEN_KEYS = new Set([
  "deviceId",
  "device_id",
  "prb_id",
  "probe_id",
  "sensor_id",
  "sensorId",
  "location",
  "rx",
  "callSign",
  "call_sign",
  "loc",
  "lat",
  "lon",
  "lng",
  "latitude",
  "longitude",
  "coordinates",
  "address",
  "asn",
  "asn_v4",
  "values",
  "timeline",
  "requestParameters",
  "perf",
]);

/** Fragments of raw ioda and ripestat payloads. */
const RAW_SERIES_MARKERS = [
  '"requestParameters"',
  '"datasource"',
  '"timeUse"',
  '"backend"',
  '"starttime"',
  '"timeline"',
];

const PATH_PATTERNS = [/\/Users\//, /\/Volumes\//, /\/home\//, /\/private\//, /[A-Za-z]:\\/];

function readGz(path: string): unknown {
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"));
}

function readOptionalGz(path: string): unknown[] {
  if (!existsSync(path)) return [];
  const parsed = readGz(path);
  return Array.isArray(parsed) ? parsed : [];
}

function collectKeys(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, into);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      collectKeys(item, into);
    }
  }
}

/** Numbers outside timestamp fields: bin figures, never an id or a coordinate. */
function figures(value: unknown, key: string, into: number[]): void {
  if (typeof value === "number") {
    if (key !== "startUtc") into.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) figures(item, key, into);
  } else if (typeof value === "object" && value !== null) {
    for (const [k, item] of Object.entries(value)) figures(item, k, into);
  }
}

// Identifiers read from the committed fixtures, so the scan checks real values.
const sensorFixtures = join(root, "fixtures/sensor-community/iberia");
const wsprFixtures = join(root, "fixtures/wspr/iberia");
const atlasFixtures = join(root, "fixtures/ripe-atlas/iberia");

const sensorRows = readOptionalGz(join(sensorFixtures, "sensors.json.gz")) as Record<
  string,
  unknown
>[];
const receiverRows = readOptionalGz(join(wsprFixtures, "receivers.json.gz")) as Record<
  string,
  unknown
>[];
const connectionRows = readOptionalGz(join(atlasFixtures, "connections.json.gz")) as Record<
  string,
  unknown
>[];

const deviceIds = new Set<number>();
for (const row of sensorRows) {
  for (const field of ["sensor_id", "location"]) {
    const id = row[field];
    if (typeof id === "number" && id >= 10000) deviceIds.add(id);
  }
}
for (const row of connectionRows) {
  const id = row["prb_id"];
  if (typeof id === "number" && id >= 10000) deviceIds.add(id);
}

const callSigns = receiverRows
  .map((row) => row["rx"])
  .filter((rx): rx is string => typeof rx === "string" && /^[A-Z0-9/]{4,}$/.test(rx));

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness(DEFAULT_TOOLS, root);
});

afterAll(async () => {
  await harness.close();
});

async function textOf(name: string, args: Record<string, unknown>): Promise<string> {
  const result = await harness.call(name, args);
  const content = result.content as { type: string; text?: string }[];
  return content.map((block) => block.text ?? "").join("\n");
}

function expectNoPath(text: string, label: string): void {
  expect(text.includes(root), `${label} contains the repository root`).toBe(false);
  expect(
    text.includes(JSON.stringify(root).slice(1, -1)),
    `${label} contains the escaped root`,
  ).toBe(false);
  for (const pattern of PATH_PATTERNS) {
    expect(pattern.test(text), `${label} matches ${String(pattern)}`).toBe(false);
  }
}

describe("leak scan: every tool answer", () => {
  it("never contains an absolute path or the repository root", async () => {
    const first = events[0];
    const calls: { name: string; args: Record<string, unknown> }[] = [
      { name: "list_events", args: {} },
      { name: "list_witnesses", args: {} },
      { name: "scoreboard", args: {} },
      { name: "target", args: {} },
      { name: "target", args: { event: "nowhere" } },
      { name: "compare", args: { event: "nowhere", statistic: "peakShare" } },
      { name: "window", args: { event: "nowhere", zone: "ES", witness: "ripe-atlas" } },
      { name: "window", args: { event: first?.id ?? "iberia", zone: "XX", witness: "ripe-atlas" } },
      { name: "window", args: { event: first?.id ?? "iberia", zone: "ES", witness: "nope" } },
    ];
    for (const event of events) {
      calls.push({ name: "target", args: { event: event.id } });
      calls.push({ name: "compare", args: { event: event.id, statistic: "peakShare" } });
      calls.push({ name: "compare", args: { event: event.id, statistic: "minOverNormal" } });
      for (const zone of event.countries) {
        for (const witness of ALL_WITNESSES) {
          calls.push({ name: "window", args: { event: event.id, zone, witness } });
        }
      }
    }
    for (const call of calls) {
      const text = await textOf(call.name, call.args);
      expectNoPath(text, `${call.name} ${JSON.stringify(call.args)}`);
    }
  }, 120_000);
});

describe("leak scan: window answers", () => {
  it("echo no device id, call sign, coordinate or raw series for any witness", async () => {
    let scanned = 0;
    for (const event of events) {
      for (const zone of event.countries) {
        for (const witness of ALL_WITNESSES) {
          for (const weekOffset of event.id === "iberia" ? [0, 1, 2, 3] : [0]) {
            const label = `${event.id}/${zone}/${witness}/w${String(weekOffset)}`;
            const text = await textOf("window", { event: event.id, zone, witness, weekOffset });
            scanned += 1;
            expectNoPath(text, label);

            for (const marker of RAW_SERIES_MARKERS) {
              expect(text.includes(marker), `${label} carries ${marker}`).toBe(false);
            }

            // A witness that does not cover the zone answers with an error message, not JSON.
            if (!text.trimStart().startsWith("{")) continue;
            const answer: unknown = JSON.parse(text);
            const keys = new Set<string>();
            collectKeys(answer, keys);
            for (const key of keys) {
              expect(FORBIDDEN_KEYS.has(key), `${label} has the key "${key}"`).toBe(false);
            }

            const record = answer as { kind?: string; bins?: unknown[] };
            if (record.kind === "device" || record.kind === "heartbeat") {
              const numbers: number[] = [];
              figures(record.bins, "", numbers);
              for (const n of numbers) {
                expect(
                  Number.isInteger(n),
                  `${label} has the non-integer figure ${String(n)}`,
                ).toBe(true);
                expect(deviceIds.has(n), `${label} echoes the device id ${String(n)}`).toBe(false);
              }
            }
            for (const sign of callSigns) {
              expect(text.includes(`"${sign}"`), `${label} echoes a call sign`).toBe(false);
            }
          }
        }
      }
    }
    expect(scanned).toBeGreaterThan(0);
  }, 180_000);

  it("scans real identifiers, so the check can fail", () => {
    // Guard against a vacuous pass when the heartbeat fixtures are absent.
    if (!existsSync(join(sensorFixtures, "sensors.json.gz"))) return;
    expect(deviceIds.size).toBeGreaterThan(0);
    expect(callSigns.length).toBeGreaterThan(0);
  });
});
