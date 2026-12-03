// Validators for the replay bundle and the catalogue index.
// They check the envelope and the fields the interface reads. Inside a ZoneResult only the
// provenance of Facts is checked (provenance.ts).
// Neither function throws: every failure becomes `{ ok: false, path }`.
import { badHours, badStringList } from "./lists.js";
import { checkProvenance } from "./provenance.js";
import type { CatalogIndex, ReplayBundle } from "./types.js";
import { checkLiveMarks } from "./validate-live.js";

export type ValidationResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly path: string };

class Fail extends Error {
  constructor(readonly path: string) {
    super(path);
  }
}

const CERTAINTIES: readonly string[] = ["official", "measured", "inferred", "reference"];
const VERDICTS: readonly string[] = ["match", "differs", "no-precise-source"];
const GRADES: readonly string[] = ["official", "press", "encyclopedia"];
const MIN_CELL_KM = 100;

function fail(path: string): never {
  throw new Fail(path);
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isStr(x: unknown): x is string {
  return typeof x === "string" && x.length > 0;
}

function isTime(x: unknown): boolean {
  return (typeof x === "number" && Number.isFinite(x)) || isStr(x);
}

function record(x: unknown, path: string): Record<string, unknown> {
  return isRecord(x) ? x : fail(path);
}

function str(x: unknown, path: string): string {
  return isStr(x) ? x : fail(path);
}

function strArray(x: unknown, path: string): string[] {
  if (!Array.isArray(x)) return fail(path);
  x.forEach((v, i) => str(v, `${path}[${i}]`));
  return x as string[];
}

function isIana(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

function checkName(x: unknown, path: string): string {
  const name = str(x, path);
  const lower = name.toLowerCase();
  if (lower.includes("blackout") || lower.includes("power outage")) fail(path);
  return name;
}

function checkKind(x: unknown, path: string): void {
  if (x !== "recorded" && x !== "simulation") fail(path);
}

function checkTimeZone(x: unknown, path: string): void {
  if (!isStr(x) || !isIana(x)) fail(path);
}

function checkZoneTimeZones(x: unknown, zones: readonly string[], path: string): void {
  const map = record(x, path);
  for (const z of zones) {
    const key = `${path}.${z}`;
    if (!Object.hasOwn(map, z)) fail(key);
    checkTimeZone(map[z], key);
  }
}

function checkBins(x: unknown, path: string): number[] {
  if (!Array.isArray(x) || x.length === 0) return fail(path);
  x.forEach((v, i) => {
    if (typeof v !== "number" || !Number.isFinite(v)) fail(`${path}[${i}]`);
  });
  const bins = x as number[];
  if (bins.length > 1) {
    const step = (bins[1] as number) - (bins[0] as number);
    if (!(step > 0)) fail(`${path}[1]`);
    for (let i = 2; i < bins.length; i++) {
      if ((bins[i] as number) - (bins[i - 1] as number) !== step) fail(`${path}[${i}]`);
    }
  }
  return bins;
}

function checkZoneKeys(
  x: unknown,
  zones: readonly string[],
  path: string,
): Record<string, unknown> {
  const map = record(x, path);
  for (const key of Object.keys(map)) {
    if (!zones.includes(key)) fail(`${path}.${key}`);
  }
  return map;
}

function checkBinKeys(x: unknown, bins: readonly number[], path: string): Record<string, unknown> {
  const map = record(x, path);
  const known = new Set(bins.map(String));
  for (const key of Object.keys(map)) {
    if (!known.has(key)) fail(`${path}.${key}`);
  }
  return map;
}

function checkResultMaps(
  x: unknown,
  zones: readonly string[],
  bins: readonly number[],
  path: string,
): void {
  const byZone = checkZoneKeys(x, zones, path);
  for (const [zone, perBin] of Object.entries(byZone)) {
    const inner = checkBinKeys(perBin, bins, `${path}.${zone}`);
    for (const [bin, result] of Object.entries(inner)) record(result, `${path}.${zone}.${bin}`);
  }
}

function checkSeries(x: unknown, zones: readonly string[], path: string): void {
  const byZone = checkZoneKeys(x, zones, path);
  for (const [zone, list] of Object.entries(byZone)) {
    const lp = `${path}.${zone}`;
    if (!Array.isArray(list)) fail(lp);
    list.forEach((s: unknown, i: number) => {
      const sp = `${lp}[${i}]`;
      const series = record(s, sp);
      str(series["family"], `${sp}.family`);
      if (strArray(series["sourceId"], `${sp}.sourceId`).length === 0) fail(`${sp}.sourceId`);
      if (!isTime(series["retrievedAt"])) fail(`${sp}.retrievedAt`);
      if (typeof series["certainty"] !== "string" || !CERTAINTIES.includes(series["certainty"])) {
        fail(`${sp}.certainty`);
      }
      if (!Array.isArray(series["points"])) fail(`${sp}.points`);
    });
  }
}

function checkBeaconCells(x: unknown, bins: readonly number[], path: string): void {
  const byBin = checkBinKeys(x, bins, path);
  for (const [bin, cells] of Object.entries(byBin)) {
    const bp = `${path}.${bin}`;
    if (!Array.isArray(cells)) fail(bp);
    cells.forEach((c: unknown, i: number) => {
      const cp = `${bp}[${i}]`;
      const cell = record(c, cp);
      str(cell["family"], `${cp}.family`);
      const size = cell["cellSizeKm"];
      if (typeof size !== "number" || !Number.isFinite(size) || size < MIN_CELL_KM) {
        fail(`${cp}.cellSizeKm`);
      }
    });
  }
}

function checkFamilyCounts(x: unknown, bins: readonly number[], path: string): void {
  const byBin = checkBinKeys(x, bins, path);
  for (const [bin, families] of Object.entries(byBin)) record(families, `${path}.${bin}`);
}

function checkVerifiedAccount(x: unknown, path: string): void {
  const acct = record(x, path);
  if (typeof acct["verdict"] !== "string" || !VERDICTS.includes(acct["verdict"]))
    fail(`${path}.verdict`);
  const grade = acct["sourceGrade"];
  if (grade !== null && (typeof grade !== "string" || !GRADES.includes(grade)))
    fail(`${path}.sourceGrade`);
  str(acct["assumedOnsetUtc"], `${path}.assumedOnsetUtc`);
  const verified = acct["verifiedOnsetUtc"];
  if (verified !== null && !isStr(verified)) fail(`${path}.verifiedOnsetUtc`);
}

// Check order, first failure wins: input is an object; id; kind; name (also the word rule);
// zones; zoneTimeZones (one valid IANA name per zone, in zone order); timeZone; bins; results;
// hindsight; series (sourceId, retrievedAt, certainty per series); beaconCells (family, then
// cellSizeKm per cell); familyCounts; creditLines; verifiedAccount; missingWitnesses; provenance
// (every Fact matches the kind, see provenance.ts). The path names the field,
// for example "zoneTimeZones.PT" or "beaconCells.1745836800[0].cellSizeKm".
export function validateReplayBundle(input: unknown): ValidationResult<ReplayBundle> {
  try {
    const b = record(input, "$");
    str(b["id"], "id");
    if (b["kind"] !== "live") checkKind(b["kind"], "kind");
    checkName(b["name"], "name");
    const zones = strArray(b["zones"], "zones");
    checkZoneTimeZones(b["zoneTimeZones"], zones, "zoneTimeZones");
    checkTimeZone(b["timeZone"], "timeZone");
    const bins = checkBins(b["bins"], "bins");
    checkResultMaps(b["results"], zones, bins, "results");
    checkResultMaps(b["hindsight"], zones, bins, "hindsight");
    checkSeries(b["series"], zones, "series");
    checkBeaconCells(b["beaconCells"], bins, "beaconCells");
    checkFamilyCounts(b["familyCounts"], bins, "familyCounts");
    strArray(b["creditLines"], "creditLines");
    checkVerifiedAccount(b["verifiedAccount"], "verifiedAccount");
    const missing = badStringList(b["missingWitnesses"], "missingWitnesses");
    if (missing !== null) fail(missing);
    const live = checkLiveMarks(b);
    if (live !== null) fail(live);
    const bad = checkProvenance(b, b["kind"] === "simulation" ? "simulation" : "recorded");
    if (bad !== null) fail(bad);
    return { ok: true, value: b as unknown as ReplayBundle };
  } catch (e) {
    return { ok: false, path: e instanceof Fail ? e.path : "$" };
  }
}

function checkEntry(x: unknown, path: string): void {
  const e = record(x, path);
  str(e["id"], `${path}.id`);
  checkName(e["name"], `${path}.name`);
  checkKind(e["kind"], `${path}.kind`);
  const zones = strArray(e["zones"], `${path}.zones`);
  checkZoneTimeZones(e["zoneTimeZones"], zones, `${path}.zoneTimeZones`);
  str(e["bundlePath"], `${path}.bundlePath`);
  str(e["assumedOnsetUtc"], `${path}.assumedOnsetUtc`);
  const verified = e["verifiedOnsetUtc"];
  if (verified !== null && !isStr(verified)) fail(`${path}.verifiedOnsetUtc`);
  checkTimeZone(e["timeZone"], `${path}.timeZone`);
  if (typeof e["verdict"] !== "string" || !VERDICTS.includes(e["verdict"])) fail(`${path}.verdict`);
  const missing = badStringList(e["missingWitnesses"], `${path}.missingWitnesses`);
  if (missing !== null) fail(missing);
  const hours = badHours(e["hoursAfterOnset"], `${path}.hoursAfterOnset`);
  if (hours !== null) fail(hours);
}

// Check order, first failure wins: input is an object; generatedBy (script, inputs, generatedAt);
// events; then per entry, in list order: id, name (also the word rule), kind, zones,
// zoneTimeZones, bundlePath, assumedOnsetUtc, verifiedOnsetUtc, timeZone, verdict, missingWitnesses, hoursAfterOnset.
// The path reads like "events[2].name". An empty `events` list is valid.
export function validateCatalogIndex(input: unknown): ValidationResult<CatalogIndex> {
  try {
    const c = record(input, "$");
    const by = record(c["generatedBy"], "generatedBy");
    str(by["script"], "generatedBy.script");
    strArray(by["inputs"], "generatedBy.inputs");
    str(by["generatedAt"], "generatedBy.generatedAt");
    const events = c["events"];
    if (!Array.isArray(events)) fail("events");
    events.forEach((e: unknown, i: number) => checkEntry(e, `events[${i}]`));
    return { ok: true, value: c as unknown as CatalogIndex };
  } catch (e) {
    return { ok: false, path: e instanceof Fail ? e.path : "$" };
  }
}
