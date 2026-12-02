import { corruptFixture, invalidArgument, invalidEventId } from "./errors.ts";
import { loadEvents } from "./events.ts";
import { toolShapes } from "./schemas.ts";
import type { CompareArgs } from "./schemas.ts";
import type { Entry } from "./target-tool.ts";
import { loadEntries } from "./target-tool.ts";
import { toleranceFor } from "./tolerance.ts";
import type { StatisticKind } from "./tolerance.ts";
import type { NoEngineValue, NotBuiltYet, ToolDefinition } from "./tool-types.ts";

/** Value the engine returns for one statistic; the contract is in design.md. */
export type EngineStatisticValue =
  | { kind: "number"; value: number }
  | { kind: "count" | "windowStart" | "list"; value: number | string | readonly unknown[] };

export type EngineStatisticsFor = (
  eventId: string,
  statistic: string,
) => EngineStatisticValue | undefined;

/**
 * Looks up `engineStatisticsFor` in `@flatline/engine` at call time. A missing package, a
 * missing build or a missing export all give `{ ok: false }`. The specifier is held in a
 * variable so the type checker does not need the package to exist.
 */
export async function loadEngineStatistics(): Promise<
  { ok: true; fn: EngineStatisticsFor } | { ok: false }
> {
  const specifier = "@flatline/engine";
  let mod: Record<string, unknown>;
  try {
    mod = (await import(specifier)) as Record<string, unknown>;
  } catch {
    return { ok: false };
  }
  const fn = mod.engineStatisticsFor;
  return typeof fn === "function" ? { ok: true, fn: fn as EngineStatisticsFor } : { ok: false };
}

type Comparable = number | string | readonly unknown[] | null;

export interface Comparison {
  engineValue: Comparable;
  targetValue: Comparable;
  absoluteDifference: number | null;
  tolerance: number;
  pass: boolean;
  reason?: string;
}

/** Epoch seconds are accepted for window starts and shown as ISO 8601, like the reference. */
function normaliseWindowStart(value: unknown): unknown {
  return typeof value === "number" && Number.isFinite(value)
    ? new Date(value * 1000).toISOString().replace(".000Z", "Z")
    : value;
}

/** The pass rule: within tolerance for ratios, exact equality for everything else. */
export function compareValues(
  kind: StatisticKind,
  engine: EngineStatisticValue,
  target: Comparable,
): Comparison {
  const tolerance = toleranceFor(kind);
  const base = { engineValue: engine.value as Comparable, targetValue: target, tolerance };
  const fail = (reason: string): Comparison => ({
    ...base,
    absoluteDifference: null,
    pass: false,
    reason,
  });

  if (kind === "number" || kind === "count") {
    if (typeof engine.value !== "number" || !Number.isFinite(engine.value)) {
      return fail("engine value is not a finite number");
    }
    if (typeof target !== "number" || !Number.isFinite(target)) {
      return fail("reference value is not a finite number");
    }
    const difference = Math.abs(engine.value - target);
    return {
      ...base,
      absoluteDifference: difference,
      pass: kind === "count" ? engine.value === target : difference <= tolerance,
    };
  }
  const engineValue = kind === "windowStart" ? normaliseWindowStart(engine.value) : engine.value;
  const equal = JSON.stringify(engineValue) === JSON.stringify(target);
  return { ...base, engineValue: engineValue as Comparable, absoluteDifference: null, pass: equal };
}

function sorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

/** Zone-qualified name, such as `ES.peakShare`, for statistics that exist per zone. */
function qualified(entry: Entry): string {
  return entry.zone === null ? entry.statistic : `${entry.zone}.${entry.statistic}`;
}

async function compareHandler(args: CompareArgs, context: { repoRoot: string }) {
  let entries: Entry[];
  try {
    const events = loadEvents(context.repoRoot);
    if (!events.some((e) => e.id === args.event)) {
      return invalidEventId(
        args.event,
        events.map((e) => e.id),
      );
    }
    entries = loadEntries(context.repoRoot).filter((e) => e.event === args.event);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unreadable";
    return corruptFixture("reference", reason);
  }

  const matches = entries.filter(
    (e) => e.statistic === args.statistic || qualified(e) === args.statistic,
  );
  if (matches.length === 0) {
    const valid = sorted(
      entries.flatMap((e) => (e.zone === null ? [e.statistic] : [qualified(e)])),
    );
    return invalidArgument(
      "statistic",
      `unknown statistic "${args.statistic}" for event ${args.event}. Valid statistics: ${valid.join(", ")}`,
    );
  }

  const engine = await loadEngineStatistics();
  if (!engine.ok) {
    const answer: NotBuiltYet = {
      status: "not-built-yet",
      reason: "packages/engine exports no engineStatisticsFor yet.",
    };
    return { ok: answer };
  }

  // One match is asked for by the name the caller used. Several (one per zone) are asked
  // for by their zone-qualified name, because the engine export takes no zone argument.
  const comparisons = [];
  for (const entry of matches) {
    const name = matches.length === 1 ? args.statistic : qualified(entry);
    const value = engine.fn(args.event, name);
    if (value === undefined) {
      const none: NoEngineValue = { status: "no-engine-value" };
      comparisons.push({ zone: entry.zone, statistic: name, ...none });
      continue;
    }
    comparisons.push({
      zone: entry.zone,
      statistic: name,
      kind: entry.kind,
      certainty: "reference" as const,
      source: `reference/${entry.file}`,
      ...compareValues(entry.kind, value, entry.value as Comparable),
    });
  }

  if (comparisons.length === 1 && "status" in comparisons[0]!) {
    return { ok: { status: "no-engine-value" } satisfies NoEngineValue };
  }
  return { ok: { status: "ok", event: args.event, comparisons } };
}

export const compareTool: ToolDefinition<CompareArgs> = {
  name: "compare",
  description:
    "Compare the engine's value for one event and statistic with the reference target: both values, absolute difference, tolerance and pass. Answers not-built-yet while packages/engine has no engineStatisticsFor export.",
  inputShape: toolShapes.compare,
  handler: compareHandler,
};
