/** Pure number formatting for Figure. A probability never takes an interval. */

import type { Unit } from "@flatline/catalog-types";

export function formatProbability(x: number): string {
  return x.toFixed(2);
}

/** "0.15 (0.11 to 0.19)". Only for the dark share, never for a probability. */
export function formatInterval(value: number, low: number, high: number): string {
  return `${value.toFixed(2)} (${low.toFixed(2)} to ${high.toFixed(2)})`;
}

/** Whole number with a comma as thousands separator, written by hand (no locale lookup). */
export function formatCount(n: number): string {
  const rounded = Math.round(n);
  const digits = String(Math.abs(rounded));
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rounded < 0 ? `-${grouped}` : grouped;
}

export function formatValue(value: number, unit: Unit): string {
  if (unit === "probability" || unit === "share") return formatProbability(value);
  if (unit === "count") return formatCount(value);
  return String(value);
}
