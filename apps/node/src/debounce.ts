/**
 * DebounceTracker: turns a stream of readings into confirmed changes.
 *
 * It keeps the last known reading (never `unknown`) and the run of consecutive reads
 * that differ from it. A change is reported on the `debounceReads`-th read of the run,
 * and carries the time of the first read of the run. An `unknown` reading changes nothing.
 * The first known reading is adopted at once as the starting point, with no debounce.
 */
import type { Reading } from "./power-reader.ts";

type Known = Exclude<Reading, "unknown">;

export type DebounceOutcome =
  | { readonly kind: "none" }
  | { readonly kind: "initial"; readonly reading: Known; readonly firstReadAt: number }
  | { readonly kind: "change"; readonly reading: Known; readonly firstReadAt: number };

const NONE: DebounceOutcome = { kind: "none" };

export class DebounceTracker {
  private known: Known | null = null;
  private candidate: Known | null = null;
  private run = 0;
  private runStartedAt = 0;
  private readonly debounceReads: number;

  constructor(debounceReads: number) {
    this.debounceReads = Math.max(1, Math.floor(debounceReads));
  }

  /** The last confirmed reading, or null before the first known reading. */
  get current(): Known | null {
    return this.known;
  }

  observe(reading: Reading, at: number): DebounceOutcome {
    if (reading === "unknown") return NONE;
    if (this.known === null) {
      this.known = reading;
      return { kind: "initial", reading, firstReadAt: at };
    }
    if (reading === this.known) {
      this.candidate = null;
      this.run = 0;
      return NONE;
    }
    if (this.candidate !== reading) {
      this.candidate = reading;
      this.run = 0;
      this.runStartedAt = at;
    }
    this.run += 1;
    if (this.run < this.debounceReads) return NONE;
    this.known = reading;
    this.candidate = null;
    this.run = 0;
    return { kind: "change", reading, firstReadAt: this.runStartedAt };
  }
}
