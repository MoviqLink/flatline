// Pure part of the map style. No runtime import of maplibre-gl.

export type FillLevel = "none" | "watch" | "confirmed";

// NaN is treated as 0 so that an opacity is always a number within [0, 1].
const clamp01 = (x: number): number => (Number.isNaN(x) || x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * Fill opacity of a covered Zone: 0.15 + 0.85 x lit share at none and watch.
 * `null` at confirmed means no fill at all (the hole in the light), not opacity 0.
 */
export function fillOpacity(level: FillLevel, litShare: number): number | null {
  if (level === "confirmed") return null;
  return 0.15 + 0.85 * clamp01(litShare);
}

/** Lit share from the fused dark share: 1 - value, clamped to 0 and 1. */
export function litShareOf(fusedDarkShare: number): number {
  return clamp01(1 - fusedDarkShare);
}
