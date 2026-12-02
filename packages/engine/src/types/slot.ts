/**
 * One earlier week of one Baseline_Slot (Piece 1, design "Data Models").
 *
 * Level_Family: `c` is the median of the slot's Bin values and `h` their raw MAD.
 * Device_Family, slot of one hour: `c` is the median devices per Bin divided by that week's
 * Fleet_Drift, `devicesSum` and `silent` are sums over the hour's Bins, `h` is null.
 * Device_Family, slot of one Bin: `c` is devices divided by Fleet_Drift, `silent` the silent
 * count, `h` and `devicesSum` are null (then `devicesSum` is read as `c`).
 */
export interface SlotWeek {
  readonly c: number;
  readonly h: number | null;
  readonly silent: number | null;
  readonly devicesSum: number | null;
}

/** Up to `baselineWeeksMax` earlier weeks of one slot, oldest first, most recent last. */
export interface SlotRing {
  readonly weeks: readonly SlotWeek[];
}
