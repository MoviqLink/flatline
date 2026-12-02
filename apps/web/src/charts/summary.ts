import type { LinePoint } from "./line-path.js";

export const NO_VALUES = "No values";

export interface SummaryValue {
  readonly t: number;
  readonly value: number;
}

export interface Summary {
  readonly first: SummaryValue | null;
  /** Earliest of the lowest values. */
  readonly lowest: SummaryValue | null;
  readonly last: SummaryValue | null;
  /** "No values" when every point is null, else empty. */
  readonly text: string;
}

/** First, lowest and last value, ignoring nulls. */
export function summarise(points: readonly LinePoint[]): Summary {
  const present: SummaryValue[] = [];
  for (const p of points) if (p.value !== null) present.push({ t: p.t, value: p.value });
  if (present.length === 0) return { first: null, lowest: null, last: null, text: NO_VALUES };
  let lowest = present[0] as SummaryValue;
  for (const p of present) if (p.value < lowest.value) lowest = p;
  return {
    first: present[0] as SummaryValue,
    lowest,
    last: present[present.length - 1] as SummaryValue,
    text: "",
  };
}
