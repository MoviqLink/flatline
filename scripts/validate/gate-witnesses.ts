// `reference/iberia-witnesses.json`: heartbeat and grid statistics of the Iberian Event
// (Requirement 10.2). `iberia2025OtherWitnesses` is in `expected.json` and is never read here.
import type { ComparisonResult } from "./compare.ts";
import { judge } from "./compare.ts";
import type { EventFixtures, FixtureFile, FixtureFs } from "./fixture-discovery.ts";
import { obj, resultOf, str, toleranceOf } from "./gate-support.ts";
import type { Json } from "./gate-support.ts";
import { isoUtc, loadEnergyCharts, loadHeartbeat, loadRedElectrica } from "./wiring.ts";
import type { FlatStatistic, Loaded } from "./wiring.ts";

export const OTHER_WITNESSES_NOTE =
  "iberia2025OtherWitnesses: hand measurements with different bins, not computed by " +
  "reference/METHOD.md, and not compared with computed figures.";

/** `<prefix>.<key>` for every key of a record, in the lab's flat naming. */
function leaves(prefix: string, record: Json): [string, unknown][] {
  return Object.entries(record).map(([k, v]) => [`${prefix}.${k}`, v]);
}

function compareFlat(
  prefix: string,
  expected: readonly [string, unknown][],
  loaded: Loaded<readonly FlatStatistic[]>,
): ComparisonResult[] {
  return expected.map(([name, value]) => {
    const path = `${prefix}.${name}`;
    return resultOf(
      path,
      value,
      loaded,
      (flat) => flat.find((f) => f.name === name)?.value,
      toleranceOf(path),
    );
  });
}

/** An absent file still has a path to name: the Iberian file names, for the zone asked for. */
function fileOrAbsent(found: FixtureFile | null | undefined, path: string): FixtureFile {
  return found ?? { path, present: false };
}

export function witnessComparisons(
  reference: Json,
  fx: EventFixtures | undefined,
  onset: number | undefined,
  fs: FixtureFs,
): ComparisonResult[] {
  const out: ComparisonResult[] = [];
  const generated = obj(reference["generated"]);
  if (fx === undefined || onset === undefined) {
    out.push(judge("iberiaWitnesses.generated.event", str(generated["event"]), undefined, "exact"));
    return out;
  }
  out.push(
    judge(
      "iberiaWitnesses.generated.assumedOnsetUtc",
      generated["assumedOnsetUtc"],
      isoUtc(onset),
      "exact",
    ),
  );
  const prefix = "iberiaWitnesses";
  const event = fx.event;

  for (const witness of ["sensorCommunity", "wspr"] as const) {
    const zones = obj(obj(reference[witness])["zones"]);
    const expected = Object.entries(zones).flatMap(([zone, stat]) =>
      leaves(`${zone}.${witness}`, obj(stat)),
    );
    const files =
      witness === "wspr"
        ? [fx.wspr.receivers, fx.wspr.reports]
        : [fx.sensorCommunity.sensors, fx.sensorCommunity.reports];
    const loaded = loadHeartbeat(
      fs,
      witness,
      files[0] as FixtureFile,
      files[1] as FixtureFile,
      onset,
    );
    out.push(...compareFlat(prefix, expected, loaded));
  }

  const charts = obj(reference["energyCharts"]);
  const chartsZone = str(charts["zone"]);
  const power = fileOrAbsent(
    fx.grid.publicPower.find((p) => p.zone === chartsZone)?.file,
    `fixtures/energy-charts/${event}/public_power.${chartsZone.toLowerCase()}.json`,
  );
  const frequency = fileOrAbsent(
    fx.grid.frequency,
    `fixtures/energy-charts/${event}/frequency.json`,
  );
  const energy = loadEnergyCharts(fs, power, frequency, chartsZone, onset);
  const chartFields = Object.entries(obj(charts["series"])).flatMap(([name, stat]) =>
    leaves(`${chartsZone}.energyCharts.series.${name}`, obj(stat)),
  );
  out.push(...compareFlat(prefix, chartFields, energy.series));
  const frequencyFields = leaves(
    `${chartsZone}.energyCharts.frequency`,
    obj(charts["frequency"]),
  ).filter(([name]) => !name.endsWith(".region"));
  out.push(...compareFlat(prefix, frequencyFields, energy.frequency));

  const ree = obj(reference["redElectrica"]);
  const reeZone = str(ree["zone"]);
  const demand = fileOrAbsent(fx.grid.demand, `fixtures/ree/${event}/demand.json`);
  const demandLoaded = loadRedElectrica(fs, demand, reeZone, onset);
  const flat: Loaded<readonly FlatStatistic[]> =
    demandLoaded.kind === "ok" ? { kind: "ok", value: demandLoaded.value.figures } : demandLoaded;
  out.push(
    ...compareFlat(
      prefix,
      leaves(`${reeZone}.redElectrica.realDemand`, obj(ree["realDemand"])),
      flat,
    ),
  );
  out.push(
    resultOf(
      `${prefix}.${reeZone}.redElectrica.lastUpdate`,
      ree["lastUpdate"],
      demandLoaded,
      (d) => d.lastUpdate,
      "exact",
    ),
  );
  return out;
}
