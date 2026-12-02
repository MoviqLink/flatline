/**
 * The one definition of a sentinel report. It has no line format.
 * Privacy: only these four fields exist.
 */
export interface SentinelReport {
  /** True when mains power is present. */
  readonly charging: boolean;
  /** Event time, UTC epoch seconds. */
  readonly t: number;
  /** Random identifier, never derived from a person or place. */
  readonly id: string;
  /** Country code, optionally followed by a cell identifier of about 100 km. */
  readonly zone: string;
}
