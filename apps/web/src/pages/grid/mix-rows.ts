import type { Fact, GenerationMix as Mix } from "@flatline/catalog-types";
import type { TokenName } from "../../styles/tokens.js";
import { formatPercent } from "../../ui/format.js";

const fuels: readonly (readonly [RegExp, TokenName])[] = [
  [/nuclear/i, "--nuclear"],
  [/coal|lignite/i, "--coal"],
  [/gas/i, "--gas"],
  [/hydro/i, "--hydro"],
  [/wind/i, "--wind"],
  [/solar/i, "--solar"],
  [/biomass|bioenergy/i, "--biomass"],
];
export const fuelColor = (name: string): TokenName =>
  fuels.find(([pattern]) => pattern.test(name))?.[1] ?? "--other";

export function commonOrigin(rows: readonly { readonly power: Fact }[]): Fact | undefined {
  const first = rows[0]?.power;
  return first &&
    rows.every(
      ({ power }) =>
        power.certainty === first.certainty &&
        power.observedAt === first.observedAt &&
        power.sourceId.length === first.sourceId.length &&
        power.sourceId.every((id, i) => id === first.sourceId[i]),
    )
    ? first
    : undefined;
}

/** Sources shown one by one. With more than one beyond that, the smaller ones are one row. */
export const MIX_ROWS = 4;

export interface MixRow {
  readonly name: string;
  /** Provenance of the input megawatts, including those combined in the last row. */
  readonly power: Fact;
  readonly megawatts: number;
  /** megawatts over the total: the part of all generation at that time. */
  readonly share: number;
}

/** "Fossil gas" reads "Gas". Every other name is printed as its publisher writes it. */
export const plainName = (name: string): string => {
  const plain = name.replace(/^Fossil /, "");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
};

/** The sources that generate, the largest first. A source at zero or taking power has no row. */
export function rowsOf(mix: Mix): MixRow[] {
  const total = mix.total.value;
  const row = (name: string, power: Fact, megawatts = power.value): MixRow => ({
    name,
    power,
    megawatts,
    share: megawatts / total,
  });
  const on = mix.sources
    .filter((s) => s.power.value > 0)
    .sort((a, b) => b.power.value - a.power.value)
    .map((s) => row(plainName(s.name), s.power));
  if (on.length <= MIX_ROWS + 1 || !commonOrigin(on)) return on;
  const rest = on.slice(MIX_ROWS);
  const sum = rest.reduce((k, r) => k + r.megawatts, 0);
  return [...on.slice(0, MIX_ROWS), row(`${rest.length} smaller sources`, rest[0]!.power, sum)];
}

/** "44 %"; a part under half of one per cent reads "<1 %", never "0 %". */
export const partText = (share: number): string =>
  share > 0 && share < 0.005
    ? "<1 %"
    : share < 1 && share >= 0.995
      ? ">99 %"
      : formatPercent(share);
