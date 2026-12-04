// The official record of the continuity of supply of each zone: the average minutes without supply
// per customer in one year and the average number of interruptions, as its publisher gives them
// (docs/SOURCES.md, with the address of each document). The years and the rules differ between
// publishers, so each record says its own.
export type SupplySource = "ceer" | "eia";

export interface SupplyRecord {
  /** Average minutes without supply per customer in `year`. */
  readonly minutes: number;
  /** Average number of interruptions per customer in `year`. */
  readonly interruptions: number;
  readonly year: number;
  /** What the publisher counts. */
  readonly scope: string;
  readonly source: SupplySource;
}

export const SUPPLY_SOURCES: Readonly<
  Record<SupplySource, { readonly publisher: string; readonly document: string }>
> = {
  ceer: {
    publisher: "Council of European Energy Regulators (CEER) and ECRB",
    document:
      "7th Benchmarking Report on the Quality of Electricity and Gas Supply (2022), Annex B",
  },
  eia: {
    publisher: "U.S. Energy Information Administration (EIA)",
    document: "Electric Power Annual, Table 11.1",
  },
};

const CEER_YEAR = 2018;
const UNPLANNED = "Unplanned long interruptions, without exceptional events.";
const ALL_EVENTS = "Unplanned long interruptions, exceptional events included.";
const ceer = (minutes: number, interruptions: number, allEvents = false): SupplyRecord => ({
  minutes,
  interruptions,
  year: CEER_YEAR,
  scope: allEvents ? ALL_EVENTS : UNPLANNED,
  source: "ceer",
});

/** By zone. A zone whose publisher gives no national figure has no record. */
export const SUPPLY_RECORD: Readonly<Record<string, SupplyRecord>> = {
  AT: ceer(25.21, 0.61),
  BE: ceer(26.48, 0.63, true),
  CH: ceer(14.0, 0.27),
  CY: ceer(36.0, 0.25),
  CZ: ceer(77.67, 1.47),
  DE: ceer(13.91, 0.25),
  DK: ceer(17.3, 0.43),
  EE: ceer(129.73, 1.37, true),
  ES: ceer(59.4, 1.26),
  FI: ceer(49.22, 1.52, true),
  FR: ceer(50.78, 0.69),
  GB: ceer(39.64, 0.47),
  GR: ceer(118.77, 1.62),
  HR: ceer(100.46, 1.63),
  HU: ceer(60.07, 0.91),
  IE: ceer(97.43, 1.23),
  IT: ceer(50.3, 1.76),
  LT: ceer(42.12, 0.68),
  LU: ceer(23.8, 0.35),
  LV: ceer(102.0, 1.89),
  NL: ceer(27.3, 0.41, true),
  NO: ceer(125.76, 1.97, true),
  PL: ceer(138.67, 2.58),
  PT: ceer(80.98, 1.55),
  RO: ceer(224.14, 3.2),
  SE: ceer(126.5, 1.49),
  SI: ceer(53.24, 1.34),
  US: {
    minutes: 125.3,
    interruptions: 1.08,
    year: 2025,
    scope: "Sustained interruptions, without major event days.",
    source: "eia",
  },
};

const MINUTES_IN_A_YEAR = 365 * 24 * 60;
/** The part of the year with supply for the average customer, from 0 to 1. */
export const availabilityOf = (r: SupplyRecord): number => 1 - r.minutes / MINUTES_IN_A_YEAR;
