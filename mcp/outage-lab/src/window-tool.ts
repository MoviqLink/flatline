import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  creditLineFor,
  parseConnections,
  parseDemand,
  parseFrequency,
  parseProbeArchive,
  parsePublicPower,
  parseSensorArchive,
  parseSignals,
  parseCountryRoutingStats,
  parseWsprArchive,
} from "@flatline/adapters";
import type {
  AdapterResult,
  DeviceWitness,
  HeartbeatWitness,
  IrregularSeries,
  LevelSeries,
  LevelWitness,
  REEWitness,
} from "@flatline/adapters";
import { z } from "zod";
import {
  isBinLayout,
  layoutBins,
  pickLevelSignal,
  levelSignals,
  reduceDevice,
  reduceHeartbeat,
  reduceLevel,
  windowStartFor,
} from "./bin.ts";
import type { BinDevice, BinLevel } from "./bin.ts";
import {
  corruptFixture,
  invalidArgument,
  invalidEventId,
  invalidWeekOffset,
  invalidWitnessId,
  invalidZone,
  toRepoRelative,
} from "./errors.ts";
import type { ToolError } from "./errors.ts";
import { loadEvents } from "./events.ts";
import type { OutageEvent } from "./events.ts";
import { fixturePaths, fixturesPresent } from "./fixtures.ts";
import type { WitnessId } from "./fixtures.ts";
import { WITNESS_REGISTRY, findEntry } from "./registry-view.ts";
import type { RegistryEntry } from "./registry-view.ts";
import { toolShapes } from "./schemas.ts";
import type { WindowArgs } from "./schemas.ts";
import type { Fact, FixturesAbsent, ToolDefinition } from "./tool-types.ts";
import { isWeekOffset, windowShiftSeconds } from "./week.ts";
import type { WeekOffset } from "./week.ts";

const EVENTS_FILE = "reference/events.json";
const FETCH_HINT =
  "Fixtures are absent on this machine. Run npm run fixtures:fetch to download them.";

/** Series each level witness answers with when the caller names none. */
const DEFAULT_SIGNALS: Readonly<Record<string, readonly string[]>> = {
  ioda: ["ping-slash24", "bgp"],
  ripestat: ["v4_prefixes_ris"],
  "energy-charts": ["Load"],
  ree: ["real"],
};

/** Unit of each series, as far as the source states it. Unknown series say so. */
function unitFor(witness: WitnessId, signal: string | undefined): string {
  switch (witness) {
    case "ripe-atlas":
    case "sensor-community":
    case "wspr":
      return "devices";
    case "ioda":
      switch (signal) {
        case "ping-slash24":
          return "/24 blocks responding";
        case "bgp":
          return "/24 blocks routed";
        case "merit-nt":
          return "unique source addresses";
        default:
          return "source units";
      }
    case "ripestat":
      return signal === "asns_ris" ? "networks" : "prefixes";
    case "energy-charts":
      if (signal === "frequency") return "Hz";
      if (signal?.startsWith("Renewable share") === true) return "%";
      return "MW";
    case "ree":
    case "rte":
    case "elexon":
      return "MW";
  }
}

type Loaded<T> = { ok: true; value: T } | { ok: false; error: ToolError };

function readFixture(repoRoot: string, path: string): Loaded<unknown> {
  const rel = toRepoRelative(path, repoRoot);
  let text: string;
  try {
    const raw = readFileSync(path);
    text = (path.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message.split(path).join(rel) : "unreadable";
    return { ok: false, error: corruptFixture(rel, reason) };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: corruptFixture(rel, "not valid JSON") };
  }
}

function adapted<T extends DeviceWitness | LevelWitness | HeartbeatWitness>(
  repoRoot: string,
  path: string,
  result: AdapterResult<T>,
): Loaded<T> {
  if (result.ok) return { ok: true, value: result.witness };
  const rel = toRepoRelative(path, repoRoot);
  return { ok: false, error: corruptFixture(rel, `${result.error.code}: ${result.error.message}`) };
}

function mtimeIso(paths: readonly string[]): string {
  let latest = 0;
  for (const path of paths) latest = Math.max(latest, statSync(path).mtimeMs);
  return new Date(latest).toISOString();
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

/** Zones that exist in a directory as `<prefix><CC><suffix>` files. */
function zonesFromDir(
  dir: string,
  pattern: RegExp,
  transform: (match: string) => string,
): string[] {
  try {
    const found: string[] = [];
    for (const name of readdirSync(dir)) {
      const match = pattern.exec(name);
      if (match?.[1] !== undefined) found.push(transform(match[1]));
    }
    return sortedUnique(found);
  } catch {
    return [];
  }
}

/** Zones a witness can be asked for, known without reading a payload. `undefined`: read the data. */
function zonesByFiles(
  repoRoot: string,
  witness: WitnessId,
  event: OutageEvent,
): readonly string[] | undefined {
  const dir = join(repoRoot, "fixtures", witness, event.id);
  switch (witness) {
    case "ioda":
      return sortedUnique([
        ...event.countries,
        ...zonesFromDir(dir, /^([A-Z]{2})\.json$/, (z) => z),
      ]);
    case "ripestat":
      return sortedUnique([
        ...event.countries,
        ...zonesFromDir(dir, /^([A-Z]{2})\.json$/, (z) => z),
      ]);
    case "energy-charts":
      return zonesFromDir(dir, /^public_power\.([a-z]{2})\.json$/, (z) => z.toUpperCase());
    case "ree":
      return ["ES"];
    default:
      return undefined;
  }
}

/** Countries and regions of the devices, with the country of each region. */
function zonesOfDevices(zones: Iterable<string>): string[] {
  const all = new Set<string>();
  for (const zone of zones) {
    all.add(zone);
    const dash = zone.indexOf("-");
    if (dash > 0) all.add(zone.slice(0, dash));
  }
  return [...all].sort();
}

function noFixtures(witness: string, event: string, weekOffset: WeekOffset): ToolError {
  const week = weekOffset === 0 ? "" : ` for weekOffset ${String(weekOffset)}`;
  return invalidArgument("witness", `"${witness}" has no fixtures for event "${event}"${week}`);
}

type Reduced =
  | {
      kind: "device" | "heartbeat";
      bins: BinDevice[];
      zones: string[];
    }
  | {
      kind: "level";
      bins: BinLevel[];
      signal: string;
      signals: string[];
      creditLine?: string;
    };

export interface WindowOptions extends WindowArgs {
  signal?: string | undefined;
}

export const windowTool: ToolDefinition<WindowOptions> = {
  name: "window",
  description:
    "Return up to 96 five-minute bins of one witness, zone and event, from onset minus 5 hours " +
    "(minus the week offset times 7 days) to onset plus 3 hours. Device and heartbeat " +
    "witnesses give expected, reporting and silent per bin; level witnesses give one value " +
    "per bin, null when the source published nothing. Level witnesses answer with one " +
    "series: name it with `signal`, or the default is used and the others are listed. " +
    "Only computed figures are returned, no device identifiers.",
  inputShape: { ...toolShapes.window, signal: z.string().optional() },
  handler: (args, { repoRoot }) => {
    let events: readonly OutageEvent[];
    try {
      events = loadEvents(repoRoot);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unreadable";
      return corruptFixture(EVENTS_FILE, reason);
    }

    const event = events.find((e) => e.id === args.event);
    if (event === undefined) {
      return invalidEventId(
        args.event,
        events.map((e) => e.id),
      );
    }
    const entry: RegistryEntry | undefined = findEntry(args.witness);
    if (entry === undefined) {
      return invalidWitnessId(
        args.witness,
        WITNESS_REGISTRY.map((w) => w.id),
      );
    }
    if (args.signal !== undefined && entry.kind !== "level") {
      return invalidArgument(
        "signal",
        `"${entry.id}" is a ${entry.kind} witness and has no series`,
      );
    }
    const week: unknown = args.weekOffset;
    if (!isWeekOffset(week)) return invalidWeekOffset(week);
    const weekOffset: WeekOffset = week;

    // A witness with fixtures for the event Window only has no earlier weeks.
    const zoneProbe = event.countries[0] ?? "";
    if (weekOffset !== 0 && fixturePaths(repoRoot, entry.id, event.id, zoneProbe, 0).length > 0) {
      if (fixturePaths(repoRoot, entry.id, event.id, zoneProbe, weekOffset).length === 0) {
        return invalidArgument(
          "weekOffset",
          `witness "${entry.id}" has fixtures for weekOffset 0 only`,
        );
      }
    }

    const known = zonesByFiles(repoRoot, entry.id, event);
    if (known !== undefined && !known.includes(args.zone)) return invalidZone(args.zone, known);

    const paths = fixturePaths(repoRoot, entry.id, event.id, args.zone, weekOffset);
    if (!entry.storable && !fixturesPresent(repoRoot, entry.id, event.id, args.zone, weekOffset)) {
      const absent: FixturesAbsent = { status: "fixtures-absent", hint: FETCH_HINT };
      return { ok: absent };
    }
    if (paths.length === 0 || !paths.every((p) => fixturePathExists(p))) {
      return noFixtures(entry.id, event.id, weekOffset);
    }

    const layout = layoutBins(
      windowStartFor(event.onsetUtc, windowShiftSeconds(weekOffset)),
      args.firstBin,
      args.binCount,
    );
    if (!isBinLayout(layout)) return layout;

    const reduced = reduce(repoRoot, entry, paths, args, layout);
    if ("isError" in reduced) return reduced;

    if (reduced.kind !== "level" && !reduced.zones.includes(args.zone)) {
      return invalidZone(args.zone, reduced.zones);
    }
    const signal = reduced.kind === "level" ? reduced.signal : undefined;
    const creditLine =
      reduced.kind === "level" && reduced.creditLine !== undefined
        ? reduced.creditLine
        : entry.creditLine;

    const fact: Omit<Fact<null>, "value"> = {
      unit: unitFor(entry.id, signal),
      sourceId: entry.id,
      observedAt: new Date(layout.windowStartUtc * 1000).toISOString(),
      retrievedAt: mtimeIso(paths),
      certainty: "measured",
      creditLine,
    };

    return {
      ok: {
        event: event.id,
        zone: args.zone,
        witness: entry.id,
        weekOffset,
        kind: reduced.kind,
        ...(reduced.kind === "level" ? { signal: reduced.signal, signals: reduced.signals } : {}),
        firstBin: layout.firstBin,
        binCount: reduced.bins.length,
        bins: reduced.bins,
        fact,
      },
    };
  },
};

function fixturePathExists(path: string): boolean {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
}

type Layout = Parameters<typeof reduceDevice>[3];

function reduce(
  repoRoot: string,
  entry: RegistryEntry,
  paths: readonly string[],
  args: WindowOptions,
  layout: Layout,
): Reduced | ToolError {
  const first = paths[0] ?? "";
  const second = paths[1] ?? "";
  const read = (path: string): Loaded<unknown> => readFixture(repoRoot, path);

  switch (entry.id) {
    case "ripe-atlas": {
      const probesFile = read(second);
      if (!probesFile.ok) return probesFile.error;
      const archive = adapted(repoRoot, second, parseProbeArchive(probesFile.value));
      if (!archive.ok) return archive.error;
      const connections = read(first);
      if (!connections.ok) return connections.error;
      const witness = adapted(repoRoot, first, parseConnections(connections.value, archive.value));
      if (!witness.ok) return witness.error;
      const zones = archive.value.populations.map((p) => p.zone);
      return {
        kind: "device",
        bins: reduceDevice(archive.value.populations, witness.value.events, args.zone, layout),
        zones: zonesOfDevices(zones),
      };
    }
    case "sensor-community":
    case "wspr": {
      const left = read(first);
      if (!left.ok) return left.error;
      const right = read(second);
      if (!right.ok) return right.error;
      const parsed =
        entry.id === "wspr"
          ? parseWsprArchive(left.value, right.value)
          : parseSensorArchive(left.value, right.value);
      const witness = adapted(repoRoot, first, parsed);
      if (!witness.ok) return witness.error;
      return {
        kind: "heartbeat",
        bins: reduceHeartbeat(witness.value.devices, witness.value.reports, args.zone, layout),
        zones: zonesOfDevices(witness.value.devices.map((d) => d.zone)),
      };
    }
    case "ioda":
    case "ripestat": {
      const file = read(first);
      if (!file.ok) return file.error;
      const parsed =
        entry.id === "ioda"
          ? parseSignals(file.value, args.zone)
          : parseCountryRoutingStats(file.value, args.zone);
      const witness = adapted(repoRoot, first, parsed);
      if (!witness.ok) return witness.error;
      return levelAnswer(entry, witness.value, args, layout);
    }
    case "energy-charts": {
      const power = read(first);
      if (!power.ok) return power.error;
      const powerWitness = adapted(repoRoot, first, parsePublicPower(power.value, args.zone));
      if (!powerWitness.ok) return powerWitness.error;
      const series: (LevelSeries | IrregularSeries)[] = [...powerWitness.value.series];
      const freq = read(second);
      if (!freq.ok) return freq.error;
      const freqWitness = adapted(repoRoot, second, parseFrequency(freq.value, args.zone));
      if (!freqWitness.ok) return freqWitness.error;
      series.push(...freqWitness.value.series);
      return levelAnswer(entry, { kind: "level", series }, args, layout);
    }
    case "ree": {
      const file = read(first);
      if (!file.ok) return file.error;
      const witness = adapted(repoRoot, first, parseDemand(file.value, args.zone));
      if (!witness.ok) return witness.error;
      return levelAnswer(entry, witness.value, args, layout, creditLineFor(entry, witness.value));
    }
    case "rte":
    case "elexon":
      // Read by the live reading only: `fixturePaths` gives no file, so no call gets here.
      return noFixtures(entry.id, args.event, 0);
  }
}

function levelAnswer(
  entry: RegistryEntry,
  witness: LevelWitness | REEWitness,
  args: WindowOptions,
  layout: Layout,
  creditLine?: string,
): Reduced | ToolError {
  const signals = levelSignals(witness);
  let signal: string | undefined;
  if (args.signal !== undefined) {
    if (!signals.includes(args.signal)) {
      return invalidArgument(
        "signal",
        `unknown series "${args.signal}" for "${entry.id}"; available: ${signals.join(", ")}`,
      );
    }
    signal = args.signal;
  } else {
    signal = pickLevelSignal(witness, DEFAULT_SIGNALS[entry.id] ?? []);
  }
  if (signal === undefined) {
    return invalidArgument("signal", `"${entry.id}" has no series for this zone`);
  }
  return {
    kind: "level",
    bins: reduceLevel(witness, signal, layout),
    signal,
    signals,
    ...(creditLine === undefined ? {} : { creditLine }),
  };
}
