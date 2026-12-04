export const RTE_CONTEXT_FIELDS = ["prevision_j", "taux_co2"] as const;

export interface RteContext {
  readonly at: number;
  readonly forecast: number | null;
  readonly deviation: number | null;
  readonly carbon: number | null;
  readonly batteryCharge: number | null;
  readonly batteryDischarge: number | null;
  readonly balance: number | null;
}

type Row = Readonly<Record<string, unknown>>;

export function rteContext(
  row: Row,
  at: number,
  output: readonly string[],
  number: (value: unknown) => number | null,
): RteContext {
  const read = (key: string): number | null => number(row[key]);
  const demand = read("consommation");
  const forecast = read("prevision_j");
  const charge = read("stockage_batterie");
  const discharge = read("destockage_batterie");
  const production = output.map(read);
  const balance = [charge, discharge, read("pompage"), read("ech_physiques"), ...production];
  return {
    at,
    forecast,
    deviation:
      demand === null || forecast === null || production.includes(null) ? null : demand - forecast,
    carbon: read("taux_co2"),
    batteryCharge: charge === null || charge > 0 ? null : -charge,
    batteryDischarge: discharge === null || discharge < 0 ? null : discharge,
    balance:
      demand === null || !balance.every((v) => v !== null)
        ? null
        : balance.reduce((sum, v) => sum + v, 0) - demand,
  };
}
