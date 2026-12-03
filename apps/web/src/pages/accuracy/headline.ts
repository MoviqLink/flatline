import type { ScoreboardFile } from "@flatline/catalog-types";

/** A number of the headline: a Fact value or a plain number. Null when it is not a number. */
export function headlineNumber(file: ScoreboardFile, key: string): number | null {
  const v: unknown = file.headline[key];
  if (typeof v === "number") return v;
  if (typeof v === "object" && v !== null && typeof (v as { value?: unknown }).value === "number") {
    return (v as { value: number }).value;
  }
  return null;
}
