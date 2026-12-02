// The acceptance gate: the Reference_Statistics, computed from fixtures through the adapters,
// against `reference/expected.json`, `reference/iberia-witnesses.json` and
// `reference/earlier-weeks.json` (Requirement 10, 31, 38, 45). It writes nothing.
import { adapterError, outcomeOf } from "./compare.ts";
import type { ComparisonResult, GateOutcome } from "./compare.ts";
import { discoverFixtures, missingOf } from "./fixture-discovery.ts";
import type { EventFixtures, EventRef, FixtureFs } from "./fixture-discovery.ts";
import { earlierComparisons } from "./gate-earlier.ts";
import type { EarlierWeekControl } from "./gate-earlier.ts";
import { controlComparisons, eventComparisons } from "./gate-events.ts";
import type { EventGate } from "./gate-events.ts";
import { arr, notRunFiles, obj, str } from "./gate-support.ts";
import type { Json } from "./gate-support.ts";
import { OTHER_WITNESSES_NOTE, witnessComparisons } from "./gate-witnesses.ts";
import { epoch, loadProbeZones } from "./wiring.ts";
import type { Loaded, ProbeZones } from "./wiring.ts";

export interface GridFixtureListing {
  readonly event: string;
  readonly publicPower: readonly {
    readonly zone: string;
    readonly path: string;
    readonly compared: boolean;
  }[];
  readonly frequency: { readonly path: string; readonly compared: boolean } | null;
  readonly demand: { readonly path: string; readonly compared: boolean } | null;
}

export interface GateReport {
  readonly referenceGate: {
    readonly earlierWeeks: readonly ComparisonResult[];
    readonly control: readonly ComparisonResult[];
    readonly events: readonly EventGate[];
    readonly iberiaWitnesses: readonly ComparisonResult[];
    readonly otherWitnessesNote: string;
  };
  readonly outcome: GateOutcome;
  /** Committed earlier-week RIPE Atlas files that are absent (Requirement 31.9). */
  readonly requiredMissing: readonly string[];
  /** Failures before any comparison could run. */
  readonly structural: readonly string[];
  /** Files named by a "not run" comparison, once each. */
  readonly notRunFiles: readonly string[];
  /** Every file read, sorted. */
  readonly inputs: readonly string[];
  readonly earlierWeekControls: readonly EarlierWeekControl[];
  readonly gridWitnessEvents: readonly string[];
  readonly gridFixtures: readonly GridFixtureListing[];
  /** Per Event: which `controls*.json` files are present (read by later tasks). */
  readonly iodaControls: readonly {
    readonly event: string;
    readonly present: readonly number[];
    readonly absent: readonly number[];
  }[];
  readonly mismatches: readonly ComparisonResult[];
}

/** Records the files that were read, so that the header can name every input. */
function tracked(fs: FixtureFs, log: Set<string>): FixtureFs {
  return {
    exists: (p) => fs.exists(p),
    list: (d) => fs.list(d),
    readJson: (p) => {
      const value = fs.readJson(p);
      log.add(p);
      return value;
    },
  };
}

function eventRefs(raw: unknown): EventRef[] {
  return arr(raw).map((e) => ({
    id: str(obj(e)["id"]),
    assumedOnsetUtc: str(obj(e)["assumedOnsetUtc"]),
    countries: arr(obj(e)["countries"]).map(str),
  }));
}

function emptyReport(structural: string[], inputs: Set<string>): GateReport {
  const outcome = outcomeOf([], { requiredMissing: [], structural });
  return {
    referenceGate: {
      earlierWeeks: [],
      control: [],
      events: [],
      iberiaWitnesses: [],
      otherWitnessesNote: OTHER_WITNESSES_NOTE,
    },
    outcome,
    requiredMissing: [],
    structural,
    notRunFiles: [],
    inputs: [...inputs].sort(),
    earlierWeekControls: [],
    gridWitnessEvents: [],
    gridFixtures: [],
    iodaControls: [],
    mismatches: [],
  };
}

export function runGate(source: FixtureFs): GateReport {
  const inputs = new Set<string>();
  const fs = tracked(source, inputs);
  let expected: Json;
  let witnesses: Json;
  let earlier: Json;
  let events: EventRef[];
  try {
    expected = obj(fs.readJson("reference/expected.json"));
    witnesses = obj(fs.readJson("reference/iberia-witnesses.json"));
    earlier = obj(fs.readJson("reference/earlier-weeks.json"));
    events = eventRefs(fs.readJson("reference/events.json"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "unreadable";
    return emptyReport([`cannot read the reference files: ${message}`], inputs);
  }

  const structural: string[] = [];
  const fixtures = new Map<string, EventFixtures>(
    discoverFixtures(fs, events).map((f) => [f.event, f]),
  );
  const onsets = new Map(events.map((e) => [e.id, epoch(e.assumedOnsetUtc)]));
  const expectedEvents = arr(expected["events"]);
  const eventOrder = expectedEvents.map((e) => str(obj(e)["id"]));

  // The Event-window RIPE Atlas pair is required: without it nothing of the Event can run.
  const probes = new Map<string, Loaded<ProbeZones>>();
  for (const id of eventOrder) {
    const fx = fixtures.get(id);
    if (fx === undefined) {
      structural.push(`Event ${id} of reference/expected.json is not in reference/events.json`);
      continue;
    }
    const missing = missingOf(fx.ripeAtlas.connections, fx.ripeAtlas.probes);
    if (missing.length > 0) structural.push(`required fixture absent: ${missing.join(", ")}`);
    probes.set(id, loadProbeZones(fs, fx.ripeAtlas.connections, fx.ripeAtlas.probes));
  }

  const eventGates = eventComparisons(expectedEvents, fixtures, probes, fs);
  const control = controlComparisons(obj(expected["control"]), expectedEvents, fixtures, probes);
  const earlierGate = earlierComparisons(earlier, eventOrder, onsets, fixtures, fs);
  const generatedEvent = str(obj(witnesses["generated"])["event"]);
  const iberia = witnessComparisons(
    witnesses,
    fixtures.get(generatedEvent),
    onsets.get(generatedEvent),
    fs,
  );

  const discovery: ComparisonResult[] = [...fixtures.values()].flatMap((fx) =>
    fx.grid.errors.map((e) =>
      adapterError(`fixtures.grid.${fx.event}`, null, "exact", e.path, e.message),
    ),
  );
  const all = [
    ...eventGates.flatMap((g) => g.comparisons),
    ...control,
    ...earlierGate.comparisons,
    ...iberia,
    ...discovery,
  ];
  const outcome = outcomeOf(all, { requiredMissing: earlierGate.requiredMissing, structural });
  return {
    referenceGate: {
      earlierWeeks: earlierGate.comparisons,
      control,
      events: eventGates,
      iberiaWitnesses: [...iberia, ...discovery],
      otherWitnessesNote: OTHER_WITNESSES_NOTE,
    },
    outcome,
    requiredMissing: earlierGate.requiredMissing,
    structural,
    notRunFiles: notRunFiles(all),
    inputs: [...inputs].sort(),
    earlierWeekControls: earlierGate.controls,
    gridWitnessEvents: [...fixtures.values()]
      .filter((f) => f.grid.hasGridWitness)
      .map((f) => f.event),
    gridFixtures: [...fixtures.values()]
      .filter((f) => f.grid.hasGridWitness)
      .map((f) => {
        // Only the Iberian figures of iberia-witnesses.json are targets (Requirement 45.5).
        const isReference = f.event === generatedEvent;
        const chartsZone = str(obj(witnesses["energyCharts"])["zone"]);
        return {
          event: f.event,
          publicPower: f.grid.publicPower.map((p) => ({
            zone: p.zone,
            path: p.file.path,
            compared: isReference && p.zone === chartsZone,
          })),
          frequency:
            f.grid.frequency === null
              ? null
              : { path: f.grid.frequency.path, compared: isReference },
          demand:
            f.grid.demand === null ? null : { path: f.grid.demand.path, compared: isReference },
        };
      }),
    iodaControls: [...fixtures.values()].map((f) => ({
      event: f.event,
      present: f.iodaControls.filter((c) => c.file.present).map((c) => c.week),
      absent: f.iodaControls.filter((c) => !c.file.present).map((c) => c.week),
    })),
    mismatches: all.filter((r) => r.status === "fail"),
  };
}
