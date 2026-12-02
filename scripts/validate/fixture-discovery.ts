// Fixture discovery for `npm run validate` (Requirements 10, 31, 39, 45).
// It finds files by name, for every Event of `reference/events.json`, and adds no code path per
// file found: a grid folder of a new Event, or a restored earlier-week file, is picked up as is.
// It reads no payload. The file system is an argument, so a test can use a fake one.

export interface FixtureFs {
  /** True when the file or directory exists. */
  exists(path: string): boolean;
  /** Names (not paths) of the entries of a directory; `[]` when it does not exist. */
  list(dir: string): string[];
  /** Parsed JSON. A `.gz` file is decompressed. Throws when the file cannot be read or parsed. */
  readJson(path: string): unknown;
}

/** An Event of `reference/events.json`. */
export interface EventRef {
  readonly id: string;
  readonly assumedOnsetUtc: string;
  readonly countries: readonly string[];
}

export type WeekOffset = 1 | 2 | 3;
/** `K` ranges over 1, 2 and 3 only (Requirement 31). */
export const WEEKS: readonly WeekOffset[] = [1, 2, 3];

export interface FixtureFile {
  readonly path: string;
  readonly present: boolean;
}

export interface GridFixtures {
  /** `fixtures/energy-charts/<event>/public_power.<cc>.json`, the zone upper-cased. */
  readonly publicPower: readonly { readonly zone: string; readonly file: FixtureFile }[];
  /** Present files only: `null` when the Event has no such file. */
  readonly frequency: FixtureFile | null;
  readonly demand: FixtureFile | null;
  /** A `public_power.*.json` whose code is not an alpha-2 code: named, never silently dropped. */
  readonly errors: readonly { readonly path: string; readonly message: string }[];
  readonly hasGridWitness: boolean;
}

export interface EventFixtures {
  readonly event: string;
  readonly countries: readonly string[];
  readonly ripeAtlas: { readonly connections: FixtureFile; readonly probes: FixtureFile };
  readonly ripeAtlasEarlier: readonly {
    readonly week: WeekOffset;
    readonly connections: FixtureFile;
    readonly probes: FixtureFile;
  }[];
  readonly ioda: readonly {
    readonly country: string;
    readonly window: FixtureFile;
    readonly earlier: readonly { readonly week: WeekOffset; readonly file: FixtureFile }[];
  }[];
  /** `controls.json` and `controls.minus<K>w.json`: listed here, read by later tasks. */
  readonly iodaControls: readonly { readonly week: 0 | WeekOffset; readonly file: FixtureFile }[];
  readonly ripestat: readonly { readonly country: string; readonly file: FixtureFile }[];
  readonly sensorCommunity: { readonly sensors: FixtureFile; readonly reports: FixtureFile };
  readonly wspr: { readonly receivers: FixtureFile; readonly reports: FixtureFile };
  readonly grid: GridFixtures;
}

const ALPHA2 = /^[A-Za-z]{2}$/;
const POWER_FILE = /^public_power\.([^.]+)\.json$/;

function file(fs: FixtureFs, path: string): FixtureFile {
  return { path, present: fs.exists(path) };
}

/** A Zone is the code in the file name, upper-cased; anything else is an error naming the file. */
export function discoverGrid(fs: FixtureFs, event: string): GridFixtures {
  const dir = `fixtures/energy-charts/${event}`;
  const publicPower: { zone: string; file: FixtureFile }[] = [];
  const errors: { path: string; message: string }[] = [];
  for (const name of fs.list(dir).sort()) {
    if (!name.startsWith("public_power.")) continue;
    const match = POWER_FILE.exec(name);
    const code = match?.[1];
    if (code === undefined || !ALPHA2.test(code)) {
      errors.push({
        path: `${dir}/${name}`,
        message: "the code in the file name is not an ISO 3166-1 alpha-2 code",
      });
      continue;
    }
    publicPower.push({ zone: code.toUpperCase(), file: file(fs, `${dir}/${name}`) });
  }
  const frequencyPath = `${dir}/frequency.json`;
  const demandPath = `fixtures/ree/${event}/demand.json`;
  const frequency = fs.exists(frequencyPath) ? file(fs, frequencyPath) : null;
  const demand = fs.exists(demandPath) ? file(fs, demandPath) : null;
  return {
    publicPower,
    frequency,
    demand,
    errors,
    hasGridWitness: publicPower.length > 0 || frequency !== null || demand !== null,
  };
}

export function discoverEvent(fs: FixtureFs, event: EventRef): EventFixtures {
  const id = event.id;
  const atlas = `fixtures/ripe-atlas/${id}`;
  const ioda = `fixtures/ioda/${id}`;
  return {
    event: id,
    countries: event.countries,
    ripeAtlas: {
      connections: file(fs, `${atlas}/connections.json.gz`),
      probes: file(fs, `${atlas}/probes.json.gz`),
    },
    ripeAtlasEarlier: WEEKS.map((week) => ({
      week,
      connections: file(fs, `${atlas}/connections.minus${week}w.json.gz`),
      probes: file(fs, `${atlas}/probes.minus${week}w.json.gz`),
    })),
    ioda: event.countries.map((country) => ({
      country,
      window: file(fs, `${ioda}/${country}.json`),
      earlier: WEEKS.map((week) => ({
        week,
        file: file(fs, `${ioda}/${country}.minus${week}w.json`),
      })),
    })),
    iodaControls: [
      { week: 0, file: file(fs, `${ioda}/controls.json`) },
      ...WEEKS.map((week) => ({ week, file: file(fs, `${ioda}/controls.minus${week}w.json`) })),
    ],
    ripestat: event.countries.map((country) => ({
      country,
      file: file(fs, `fixtures/ripestat/${id}/${country}.json`),
    })),
    sensorCommunity: {
      sensors: file(fs, `fixtures/sensor-community/${id}/sensors.json.gz`),
      reports: file(fs, `fixtures/sensor-community/${id}/reports.json.gz`),
    },
    wspr: {
      receivers: file(fs, `fixtures/wspr/${id}/receivers.json.gz`),
      reports: file(fs, `fixtures/wspr/${id}/reports.json.gz`),
    },
    grid: discoverGrid(fs, id),
  };
}

export function discoverFixtures(fs: FixtureFs, events: readonly EventRef[]): EventFixtures[] {
  return events.map((e) => discoverEvent(fs, e));
}

/** The files of a Zone-window pair that are absent, named. Empty when the pair is complete. */
export function missingOf(...files: readonly FixtureFile[]): string[] {
  return files.filter((f) => !f.present).map((f) => f.path);
}
