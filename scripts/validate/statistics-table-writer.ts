// Turns the figures the reference statistics computed in one gate run into the text of
// `packages/engine/src/generated/engine-statistics-table.ts` (Requirement 41.7 to 41.9).
// Pure. It reads the `computed` side of each comparison and never the `expected` side, so a value
// that matches the reference does so because the statistics computed it.
import type { ComparisonResult } from "./compare.ts";
import type { GateReport } from "./gate.ts";

export const TABLE_FILE = "packages/engine/src/generated/engine-statistics-table.ts";
const SCRIPT = "scripts/validate/statistics-table-writer.ts";
/** The Event that `reference/iberia-witnesses.json` belongs to; the lab hard-codes it too. */
const WITNESS_EVENT = "iberia";
const NOT_COMPUTED = "not computed";

export type TableKind = "number" | "count" | "windowStart" | "list";
export interface TableValue {
  readonly kind: TableKind;
  readonly value: number | string | readonly unknown[];
}
export type StatisticsTable = ReadonlyMap<string, ReadonlyMap<string, TableValue>>;

/** The integer leaves that the lab classes as counts (`COUNT_LEAVES` of its target tool). */
const COUNT_LEAVES: ReadonlySet<string> = new Set([
  "probesConnected",
  "peakDisconnected20min",
  "operatorsInPeak",
  "devices",
  "reportingBefore",
  "reportingAfter",
  "missingAfter",
  "zones",
  "zoneHours",
  "week",
]);
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const PEAK_LEAVES = [
  "week",
  "probesConnected",
  "peakDisconnected20min",
  "peakShare",
  "operatorsInPeak",
  "peakWindowStartUtc",
] as const;

function valueOf(name: string, computed: unknown): TableValue | undefined {
  const leaf = name.slice(name.lastIndexOf(".") + 1);
  if (typeof computed === "number" && Number.isFinite(computed)) {
    return {
      kind: Number.isInteger(computed) && COUNT_LEAVES.has(leaf) ? "count" : "number",
      value: computed,
    };
  }
  if (typeof computed === "string" && ISO_TIME.test(computed) && computed !== NOT_COMPUTED) {
    return { kind: "windowStart", value: computed };
  }
  return undefined; // null, not computed, or a shape the lab does not compare
}

function put(
  table: Map<string, Map<string, TableValue>>,
  event: string,
  name: string,
  computed: unknown,
) {
  const value = valueOf(name, computed);
  if (value === undefined) return;
  const entries = table.get(event) ?? new Map<string, TableValue>();
  entries.set(name, value);
  table.set(event, entries);
}

function eventFigures(
  table: Map<string, Map<string, TableValue>>,
  rs: readonly ComparisonResult[],
) {
  for (const r of rs) {
    const m = /^events\.([^.]+)\.([^.]+)\.(.+)$/.exec(r.path);
    if (m !== null) put(table, m[1] as string, `${m[2] as string}.${m[3] as string}`, r.computed);
  }
}

function witnessFigures(
  table: Map<string, Map<string, TableValue>>,
  rs: readonly ComparisonResult[],
) {
  for (const r of rs) {
    const name = r.path.startsWith("iberiaWitnesses.")
      ? r.path.slice("iberiaWitnesses.".length)
      : "";
    if (name === "" || name.startsWith("generated.") || name.endsWith(".lastUpdate")) continue;
    put(table, WITNESS_EVENT, name, r.computed);
  }
}

function earlierFigures(
  table: Map<string, Map<string, TableValue>>,
  rs: readonly ComparisonResult[],
) {
  const rows = new Map<string, Map<string, unknown>>();
  for (const r of rs) {
    const w = /^earlierWeeks\.weeks\[([^/\]]+)\/(\d+)\]\.(zones|zoneHours)$/.exec(r.path);
    if (w !== null) {
      const base = `earlierWeeks.week${w[2] as string}`;
      put(table, w[1] as string, `${base}.${w[3] as string}`, r.computed);
      if (r.computed !== null && r.computed !== NOT_COMPUTED)
        put(table, w[1] as string, `${base}.week`, Number(w[2]));
      continue;
    }
    const p = /^earlierWeeks\.highestPeaks\[(\d+)\]\.(\w+)$/.exec(r.path);
    if (p !== null) {
      const row = rows.get(p[1] as string) ?? new Map<string, unknown>();
      row.set(p[2] as string, r.computed);
      rows.set(p[1] as string, row);
    }
  }
  for (const row of rows.values()) {
    const event = row.get("event");
    const country = row.get("country");
    const week = row.get("week");
    if (typeof event !== "string" || typeof country !== "string" || typeof week !== "number")
      continue;
    for (const leaf of PEAK_LEAVES) {
      put(
        table,
        event,
        `${country}.earlierWeeks.highestPeaks.week${String(week)}.${leaf}`,
        row.get(leaf),
      );
    }
  }
}

/** The statistics of one run, by Event and lab name. */
export function statisticsTableOf(report: GateReport): StatisticsTable {
  const table = new Map<string, Map<string, TableValue>>();
  const gate = report.referenceGate;
  eventFigures(
    table,
    gate.events.flatMap((e) => e.comparisons),
  );
  witnessFigures(table, gate.iberiaWitnesses);
  earlierFigures(table, gate.earlierWeeks);
  return table;
}

/** Input files by directory with a count, so that the header stays short and still names them. */
function inputSummary(inputs: readonly string[]): string[] {
  const dirs = new Map<string, number>();
  for (const f of inputs) {
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : ".";
    dirs.set(dir, (dirs.get(dir) ?? 0) + 1);
  }
  return [...dirs]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([d, n]) => `//   ${d}: ${String(n)} files`);
}

/** The full text of the generated module: deterministic, one entry per line. */
export function renderStatisticsTable(report: GateReport): string {
  const table = statisticsTableOf(report);
  const lines = [
    `// Generated by ${SCRIPT}, run by \`npm run validate\`. Do not edit by hand.`,
    "// Inputs (every file the run read, by directory):",
    ...inputSummary(report.inputs),
    "// Data only: no function and no side effect, so a bundler drops it from a Worker or browser bundle.",
    `import type { EngineStatisticsTable } from "../statistics/engine-statistics.js";`,
    "",
    "export const ENGINE_STATISTICS_TABLE: EngineStatisticsTable = {",
  ];
  for (const event of [...table.keys()].sort()) {
    lines.push(`  ${JSON.stringify(event)}: {`);
    const entries = [...(table.get(event) ?? [])].sort(([a], [b]) => (a < b ? -1 : 1));
    for (const [name, v] of entries)
      lines.push(`    ${JSON.stringify(name)}: ${JSON.stringify(v)},`);
    lines.push("  },");
  }
  lines.push("};", "");
  return lines.join("\n");
}
