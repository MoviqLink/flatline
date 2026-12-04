import type { Fact, GenerationMix, StateFile } from "@flatline/catalog-types";
import { ENERGY_HISTORY_SECONDS } from "./electricity-window.ts";
import type { ElectricityDetails, ElectricityFact } from "./electricity-types.ts";

/** Display fallback only. Keep the original timestamps and never send these facts to the engine. */
export function previousElectricity(
  entry: StateFile["grid"][string] | undefined,
  now: number,
  hasDemand: boolean,
): { generation: GenerationMix | null; details?: ElectricityDetails } {
  const prior = entry as
    | (typeof entry & {
        readonly details?: ElectricityDetails;
        readonly generation?: GenerationMix | null;
      })
    | undefined;
  const timely = (fact: Fact | ElectricityFact | null | undefined): boolean =>
    fact != null && fact.observedAt <= now && now - fact.observedAt <= ENERGY_HISTORY_SECONDS;
  const generation = timely(prior?.generation?.total) ? (prior?.generation ?? null) : null;
  const old = prior?.details;
  const demand = entry?.operatorFeed === true ? entry.demand : old?.demand;
  const exchange = old?.exchange;
  const energy = old?.energy;
  const freshEnergy = energy !== undefined && now - energy.used.retrievedAt <= 30 * 60;
  const details = {
    ...(!hasDemand && timely(demand) && demand !== undefined ? { demand } : {}),
    ...(timely(exchange) && exchange !== undefined ? { exchange } : {}),
    ...(freshEnergy ? { energy } : {}),
  };
  return { generation, details };
}
