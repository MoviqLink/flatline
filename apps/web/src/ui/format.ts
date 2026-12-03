import { formatRounded } from "../figure/format.js";

/** A rate or share for reading. See formatRounded: two decimals, two significant digits below 0.1. */
export const formatRate = (x: number): string => (Number.isFinite(x) ? formatRounded(x) : "n/a");

/** A share as a percentage with no decimals: 0.153 gives "15 %". */
export const formatPercent = (x: number): string => `${Math.round(x * 100)} %`;
