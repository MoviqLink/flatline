// The credit line of an operator, with the date its terms ask for (docs/SOURCES.md): the time of
// its newest complete row for RTE, the year for Elexon. Pure.
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { ZoneInput } from "../build-catalog/types.ts";
import { operatorOf } from "./operator-reshape.ts";

/** `<date>` and `<year>` of a credit line, filled from the time of the newest row. */
export function creditOf(line: string, updatedAt: number): string {
  const iso = new Date(updatedAt * 1000).toISOString();
  return line
    .split("<date>")
    .join(`${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`)
    .split("<year>")
    .join(iso.slice(0, 4));
}

interface Credited {
  readonly zones: readonly ZoneInput[];
  readonly creditLines: readonly string[];
}

/** The same window, with the credit line of every operator that holds a file of it filled in. */
export function withOperatorCredits<T extends Credited>(
  w: T,
  files: Readonly<Record<string, unknown>>,
): T {
  const swaps: (readonly [string, string])[] = [];
  for (const body of Object.values(files)) {
    const op = operatorOf(body);
    const line = WITNESS_REGISTRY.find((e) => e.id === op?.id)?.creditLine;
    if (op !== null && line !== undefined) swaps.push([line, creditOf(line, op.updatedAt)]);
  }
  if (swaps.length === 0) return w;
  const fill = (c: string): string => swaps.reduce((s, [a, b]) => s.split(a).join(b), c);
  return {
    ...w,
    creditLines: w.creditLines.map(fill),
    zones: w.zones.map((z) => ({
      ...z,
      descriptors: z.descriptors.map((d) => ({ ...d, creditLine: fill(d.creditLine) })),
    })),
  };
}
