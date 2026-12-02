import { ENGINE_STATISTICS_TABLE } from "../generated/engine-statistics-table.js";

/**
 * The lookup that the outage lab's `compare` tool calls (`mcp/outage-lab/src/compare-tool.ts`).
 * It reads a generated data module and nothing else: no file, no network, no clock. The module is
 * written by `npm run validate` from the figures the reference statistics computed.
 *
 * Names are either zone-less (`earlierWeeks.week1.zones`) or qualified by a zone id that holds no
 * dot (`ES.peakShare`, `ES-CN.sensorCommunity.devices`). Resolution rule (design, "The engine
 * statistics export"):
 *  1. the name is a key of the Event: return its value;
 *  2. otherwise, exactly one key of the Event ends with `.` plus the name and has a dot-free
 *     prefix: return its value;
 *  3. otherwise, `undefined`: unknown Event, unknown name, or a statistic that was not computed.
 */
export type EngineStatisticValue =
  | { readonly kind: "number"; readonly value: number }
  | {
      readonly kind: "count" | "windowStart" | "list";
      readonly value: number | string | readonly unknown[];
    };

export type EngineStatisticsTable = Readonly<
  Record<string, Readonly<Record<string, EngineStatisticValue>>>
>;

/** The lookup, over any table. `engineStatisticsFor` is this function bound to the generated one. */
export function lookupStatistic(
  table: EngineStatisticsTable,
  eventId: string,
  statistic: string,
): EngineStatisticValue | undefined {
  if (!Object.hasOwn(table, eventId)) return undefined;
  const event = table[eventId];
  if (event === undefined) return undefined;
  if (Object.hasOwn(event, statistic)) return event[statistic];
  const suffix = `.${statistic}`;
  let found: EngineStatisticValue | undefined;
  let count = 0;
  for (const key of Object.keys(event)) {
    if (!key.endsWith(suffix)) continue;
    if (key.slice(0, key.length - suffix.length).includes(".")) continue;
    found = event[key];
    count += 1;
  }
  return count === 1 ? found : undefined;
}

export function engineStatisticsFor(
  eventId: string,
  statistic: string,
): EngineStatisticValue | undefined {
  return lookupStatistic(ENGINE_STATISTICS_TABLE, eventId, statistic);
}
