/**
 * The power budget of docs/NODE.md, computed here and never typed by hand. Each row is either a
 * setting with its default or arithmetic on settings; `how` writes the arithmetic with its
 * inputs. Inputs: NODE_SETTINGS and BUDGET_ASSUMPTIONS.
 */
import { BUDGET_ASSUMPTIONS as A } from "./budget-settings.ts";
import { NODE_SETTINGS as N } from "./settings.ts";

export interface BudgetRow {
  readonly name: string;
  readonly value: string;
  readonly unit: string;
  readonly how: string;
}

const DAY_SECONDS = 86_400;
const HOURS_PER_DAY = 24;
const SECONDS_PER_HOUR = 3600;

/** A number as the document writes it: at most `digits` decimals, no trailing zeros. */
export const fmt = (x: number, digits = 1): string => String(Number(x.toFixed(digits)));

const v = {
  board: A.boardWatts.value,
  sensor: A.sensorWatts.value,
  eff: A.converterEfficiency.value,
  days: A.autonomyDays.value,
  depth: A.usableDepth.value,
  sun: A.peakSunHours.value,
  chain: A.chainEfficiency.value,
  body: A.reportBodyBytes.value,
  beat: N.beatSeconds.value,
  poll: N.pollSeconds.value,
  debounce: N.debounceReads.value,
  queue: N.queueMaxReports.value,
  backoff: N.retryBackoffSeconds.value,
};

/** Numbers computed once, so the rows and their checks use the same values. */
export function derived() {
  const loadWatts = (v.board + v.sensor) / v.eff;
  const dailyWh = loadWatts * HOURS_PER_DAY;
  return {
    loadWatts,
    dailyWh,
    batteryWh: (dailyWh * v.days) / v.depth,
    panelWatts: dailyWh / (v.sun * v.chain),
    beatsPerDay: DAY_SECONDS / v.beat,
    bytesPerDay: (DAY_SECONDS / v.beat) * v.body,
    queueBytes: v.queue * v.body,
    queueHours: (v.queue * v.beat) / SECONDS_PER_HOUR,
    readsPerDay: DAY_SECONDS / v.poll,
    confirmSeconds: v.debounce * v.poll,
    attemptsPerDay: DAY_SECONDS / v.backoff,
  };
}

/** Rows that are settings, read from NODE_SETTINGS, with the default stated. */
export function settingRows(): BudgetRow[] {
  const row = (name: string, value: number, unit: string): BudgetRow => ({
    name,
    value: String(value),
    unit,
    how: "setting, default",
  });
  return [
    row("beatSeconds", v.beat, "s"),
    row("pollSeconds", v.poll, "s"),
    row("debounceReads", v.debounce, "reads"),
    row("queueMaxReports", v.queue, "reports"),
    row("retryBackoffSeconds", v.backoff, "s"),
  ];
}

/** Rows that are arithmetic, in the order the document derives them. */
export function arithmeticRows(): BudgetRow[] {
  const d = derived();
  const loadSum = `(${fmt(v.board)} + ${fmt(v.sensor)}) / ${fmt(v.eff, 2)}`;
  return [
    { name: "load", value: fmt(d.loadWatts, 2), unit: "W", how: loadSum },
    { name: "energy per day", value: fmt(d.dailyWh), unit: "Wh", how: `load x ${HOURS_PER_DAY} h` },
    {
      name: "battery, nominal",
      value: fmt(d.batteryWh),
      unit: "Wh",
      how: `energy per day x ${fmt(v.days)} days / ${fmt(v.depth, 2)}`,
    },
    {
      name: "panel, rated",
      value: fmt(d.panelWatts),
      unit: "W",
      how: `energy per day / (${fmt(v.sun)} h x ${fmt(v.chain, 2)})`,
    },
    {
      name: "beats per day",
      value: fmt(d.beatsPerDay, 0),
      unit: "reports",
      how: `${DAY_SECONDS} s / beatSeconds`,
    },
    {
      name: "report bytes per day",
      value: fmt(d.bytesPerDay, 0),
      unit: "bytes",
      how: `beats per day x ${v.body} bytes`,
    },
    {
      name: "queue file, at most",
      value: fmt(d.queueBytes, 0),
      unit: "bytes",
      how: `queueMaxReports x ${v.body} bytes`,
    },
    {
      name: "queue covers",
      value: fmt(d.queueHours),
      unit: "h",
      how: `queueMaxReports x beatSeconds / ${SECONDS_PER_HOUR}`,
    },
    {
      name: "reads per day",
      value: fmt(d.readsPerDay, 0),
      unit: "reads",
      how: `${DAY_SECONDS} s / pollSeconds`,
    },
    {
      name: "change confirmed after",
      value: fmt(d.confirmSeconds, 0),
      unit: "s",
      how: "debounceReads x pollSeconds",
    },
    {
      name: "delivery attempts per day, link down, at most",
      value: fmt(d.attemptsPerDay, 0),
      unit: "attempts",
      how: `${DAY_SECONDS} s / retryBackoffSeconds`,
    },
  ];
}
