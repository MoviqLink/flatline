import type { Fact, GenerationSource } from "@flatline/catalog-types";

export type ElectricityFact = Omit<Fact, "unit"> & {
  readonly unit: Fact["unit"] | "megawatt-hours" | "grams CO₂ per kilowatt-hour";
};

export interface InstalledPower {
  readonly sources: readonly GenerationSource[];
  readonly updatedAt?: number;
  readonly scope?: "united-kingdom";
}

export interface ElectricityDetails {
  readonly demand?: Fact;
  readonly exchange?: Fact;
  readonly frequency?: Fact;
  readonly forecast?: ElectricityFact;
  readonly deviation?: ElectricityFact;
  readonly carbon?: ElectricityFact;
  readonly batteryCharge?: ElectricityFact;
  readonly batteryDischarge?: ElectricityFact;
  readonly balance?: ElectricityFact;
  readonly energy?: {
    readonly used: ElectricityFact;
    readonly covered: Fact;
    readonly since: number;
  };
  readonly installed?: InstalledPower;
}
