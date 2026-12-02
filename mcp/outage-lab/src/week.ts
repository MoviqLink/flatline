export type WeekOffset = 0 | 1 | 2 | 3;

export const SECONDS_PER_WEEK = 7 * 24 * 3600;

export function isWeekOffset(value: unknown): value is WeekOffset {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/** File suffix before the extension: "" for the event itself, ".minus1w" to ".minus3w". */
export function weekSuffix(weekOffset: WeekOffset): string {
  return weekOffset === 0 ? "" : `.minus${String(weekOffset)}w`;
}

/** Seconds to subtract from the event Window start for the given Week_Offset. */
export function windowShiftSeconds(weekOffset: WeekOffset): number {
  return weekOffset * SECONDS_PER_WEEK;
}
