import { invalidPowerCheck } from "./validate-power-check.js";
// Validator of `api/v1/state.json`. Never throws: a failure is `{ ok: false, path }`, the path of
// the first field that is missing or of the wrong type.
import { invalidDistributorReport } from "./validate-distributor-outages.js";
import type { StateFile } from "./state-types.js";
import type { ValidationResult } from "./validate.js";

class Fail extends Error {
  constructor(readonly path: string) {
    super(path);
  }
}
const fail = (path: string): never => {
  throw new Fail(path);
};
type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => typeof x === "object" && x !== null && !Array.isArray(x);
const rec = (x: unknown, p: string): Rec => (isRec(x) ? x : fail(p));
const num = (x: unknown, p: string): void => {
  if (typeof x !== "number" || !Number.isFinite(x)) fail(p);
};
const str = (x: unknown, p: string): void => {
  if (typeof x !== "string" || x.length === 0) fail(p);
};
const list = (x: unknown, p: string): unknown[] => (Array.isArray(x) ? x : fail(p));
const LEVELS = ["none", "watch", "confirmed", "no_reading"];
const CERT = ["official", "measured", "inferred", "reference"];

function fact(x: unknown, p: string): void {
  const f = rec(x, p);
  num(f["value"], `${p}.value`);
  str(f["unit"], `${p}.unit`);
  if (list(f["sourceId"], `${p}.sourceId`).length === 0) fail(`${p}.sourceId`);
  num(f["observedAt"], `${p}.observedAt`);
  num(f["retrievedAt"], `${p}.retrievedAt`);
  if (!CERT.includes(f["certainty"] as string)) fail(`${p}.certainty`);
}
const orNull = (x: unknown, p: string, check: (v: unknown, p: string) => void): void => {
  if (x !== null) check(x, p);
};

function reading(x: unknown): void {
  const r = rec(x, "reading");
  str(r["generatedAt"], "reading.generatedAt");
  if (Number.isNaN(Date.parse(r["generatedAt"] as string))) fail("reading.generatedAt");
  const w = rec(r["window"], "reading.window");
  for (const k of ["start", "end", "binSeconds"]) num(w[k], `reading.window.${k}`);
  num(r["staleAfterSeconds"], "reading.staleAfterSeconds");
  num(r["zonesWatched"], "reading.zonesWatched");
  num(r["zonesNoReading"], "reading.zonesNoReading");
  const l = rec(r["zonesByLevel"], "reading.zonesByLevel");
  for (const k of ["none", "watch", "confirmed"]) num(l[k], `reading.zonesByLevel.${k}`);
}

function zone(x: unknown, p: string): void {
  const z = rec(x, p);
  if (z["powerCheck"] !== undefined) {
    const bad = invalidPowerCheck(z["powerCheck"]);
    if (bad !== null) fail(p + ".powerCheck" + bad);
  }
  str(z["name"], `${p}.name`);
  if (!LEVELS.includes(z["level"] as string)) fail(`${p}.level`);
  num(z["bin"], `${p}.bin`);
  orNull(z["probability"], `${p}.probability`, fact);
  orNull(z["darkShare"], `${p}.darkShare`, fact);
  orNull(z["kind"], `${p}.kind`, (k, kp) => str(rec(k, kp)["value"], `${kp}.value`));
  orNull(z["darkShareInterval"], `${p}.darkShareInterval`, (v, vp) =>
    fact(rec(v, vp)["upper"], `${vp}.upper`),
  );
  orNull(z["since"], `${p}.since`, num);
  if (typeof z["recovering"] !== "boolean") fail(`${p}.recovering`);
  for (const k of ["supportingBlocks", "missingWitnesses"]) list(z[k], `${p}.${k}`);
  orNull(z["note"], `${p}.note`, str);
  orNull(z["line"], `${p}.line`, str);
  orNull(z["lineShort"], `${p}.lineShort`, str);
}

function gridZone(x: unknown, p: string): void {
  const g = rec(x, p);
  if (g["operatorFeed"] === false) return str(g["note"], `${p}.note`);
  if (g["operatorFeed"] !== true) fail(`${p}.operatorFeed`);
  fact(g["demand"], `${p}.demand`);
  for (const k of ["reference", "ratio"]) orNull(g[k], `${p}.${k}`, fact);
  list(g["series"], `${p}.series`);
  if (g["generation"] !== undefined) orNull(g["generation"], `${p}.generation`, generation);
}

function generation(x: unknown, p: string): void {
  const m = rec(x, p);
  fact(m["total"], `${p}.total`);
  for (const k of ["load", "exchange"]) if (m[k] !== undefined) orNull(m[k], `${p}.${k}`, fact);
  list(m["sources"], `${p}.sources`).forEach((s, i) => {
    const one = rec(s, `${p}.sources.${String(i)}`);
    str(one["name"], `${p}.sources.${String(i)}.name`);
    fact(one["power"], `${p}.sources.${String(i)}.power`);
  });
}

function family(x: unknown, p: string): void {
  const f = rec(x, p);
  str(f["label"], `${p}.label`);
  orNull(f["worldwide"], `${p}.worldwide`, (c, cp) =>
    fact(rec(c, cp)["reported"], `${cp}.reported`),
  );
  rec(f["byZone"], `${p}.byZone`);
  rec(f["shareByZone"], `${p}.shareByZone`);
}

function drops(x: unknown, p: string): void {
  const d = rec(x, p);
  for (const k of ["drops", "short", "connected"]) fact(d[k], `${p}.${k}`);
  list(d["perHour"], `${p}.perHour`).forEach((v, i) => num(v, `${p}.perHour.${String(i)}`));
  orNull(d["peak"], `${p}.peak`, (v, vp) => num(rec(v, vp)["count"], `${vp}.count`));
  list(d["areas"], `${p}.areas`).forEach((a, i) =>
    num(rec(a, p)["drops"], `${p}.areas.${String(i)}`),
  );
}

function source(x: unknown, p: string): void {
  const s = rec(x, p);
  orNull(s["lastObservationAt"], `${p}.lastObservationAt`, num);
  if (typeof s["answered"] !== "boolean") fail(`${p}.answered`);
  str(s["creditLine"], `${p}.creditLine`);
}

function each(x: unknown, p: string, check: (v: unknown, p: string) => void): void {
  for (const [k, v] of Object.entries(rec(x, p))) check(v, `${p}.${k}`);
}

export function validateStateFile(input: unknown): ValidationResult<StateFile> {
  try {
    const s = rec(input, "$");
    reading(s["reading"]);
    each(s["zones"], "zones", zone);
    each(s["grid"], "grid", gridZone);
    each(s["devices"], "devices", family);
    each(s["sources"], "sources", source);
    if (s["drops"] !== undefined) each(s["drops"], "drops", drops);
    if (s["distributorOutages"] !== undefined)
      each(s["distributorOutages"], "distributorOutages", (report, p) => {
        const field = invalidDistributorReport(report);
        if (field !== null) fail(field === "" ? p : `${p}.${field}`);
      });
    return { ok: true, value: s as unknown as StateFile };
  } catch (e) {
    return { ok: false, path: e instanceof Fail ? e.path : "$" };
  }
}
