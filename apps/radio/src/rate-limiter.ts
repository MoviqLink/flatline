/**
 * Rate_Limiter: a per-sender and a station limit over sliding windows.
 *
 * Sender addresses live in this object's memory only, and only while their window is open.
 * Nothing is written to disk, stdout, stderr or a log. Time comes from the clock argument,
 * in seconds. The rate-limit reply line (`encodeWaitLine`) is built by the caller.
 */
import type { RateLimiterSettings } from "./settings.ts";

export type Verdict =
  | { readonly kind: "ok" }
  | { readonly kind: "sender_limited"; readonly waitSeconds: number }
  | { readonly kind: "station_limited" };

/** One bucket for every input line that has no sender address. */
const ANONYMOUS = "anonymous";
const senderKey = (sender: string): string => `sender:${sender}`;

/** Drop timestamps that have left the window. A stamp exactly one window old is gone. */
function trim(stamps: number[], now: number, windowSeconds: number): void {
  let cut = 0;
  while (cut < stamps.length && (stamps[cut] as number) <= now - windowSeconds) cut += 1;
  if (cut > 0) stamps.splice(0, cut);
}

export class RateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private station: number[] = [];

  private readonly settings: RateLimiterSettings;
  private readonly clock: () => number;

  constructor(settings: RateLimiterSettings, clock: () => number) {
    this.settings = settings;
    this.clock = clock;
  }

  /** Number of sender buckets held in memory. A bucket whose window has passed is gone. */
  get heldBuckets(): number {
    return this.buckets.size;
  }

  /**
   * Judge one reply line for `sender` (null or empty: the shared anonymous bucket) and count
   * it. A station-limited reply is not counted. A sender-limited reply is not counted for the
   * sender, but the rate-limit line that answers it counts against the station.
   */
  checkAndCount(sender: string | null): Verdict {
    const now = this.clock();
    this.sweep(now);
    trim(this.station, now, this.settings.stationWindowSeconds);
    if (this.station.length >= this.settings.stationMaxReplies) return { kind: "station_limited" };

    const key = sender === null || sender === "" ? ANONYMOUS : senderKey(sender);
    const stamps = this.buckets.get(key) ?? [];
    if (stamps.length >= this.settings.perSenderMaxReplies) {
      const oldest = stamps[0] as number;
      this.station.push(now);
      return {
        kind: "sender_limited",
        waitSeconds: Math.ceil(oldest + this.settings.perSenderWindowSeconds - now),
      };
    }
    stamps.push(now);
    this.buckets.set(key, stamps);
    this.station.push(now);
    return { kind: "ok" };
  }

  /** Trim every bucket and discard the empty ones. */
  private sweep(now: number): void {
    for (const [key, stamps] of this.buckets) {
      trim(stamps, now, this.settings.perSenderWindowSeconds);
      if (stamps.length === 0) this.buckets.delete(key);
    }
  }
}
