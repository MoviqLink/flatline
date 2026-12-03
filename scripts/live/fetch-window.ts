// The window of a live reading: 96 bins of 300 s that end at the last complete bin before `now`.
// Pure: `now` is an argument (UTC epoch seconds), never read from a clock here.
export const BIN_SECONDS = 300;
export const WINDOW_BINS = 96;
const HOUR = 3600;

export interface LiveWindow {
  /** First bin start; a multiple of 300. */
  readonly start: number;
  /** End of the last complete bin: the last multiple of 300 not after `now`. */
  readonly end: number;
  /** Start of the last bin. */
  readonly lastBin: number;
  /**
   * The onset the reference window (onset - 5 h to onset + 3 h) needs to cover exactly these
   * 96 bins. It is not an event: it is the offset that makes the two windows the same.
   */
  readonly onset: number;
}

export function liveWindow(now: number): LiveWindow {
  const end = Math.floor(now / BIN_SECONDS) * BIN_SECONDS;
  return {
    start: end - WINDOW_BINS * BIN_SECONDS,
    end,
    lastBin: end - BIN_SECONDS,
    onset: end - 3 * HOUR,
  };
}

/** `2026-12-03T10:05:00Z`, without milliseconds. */
export const isoSeconds = (epoch: number): string =>
  new Date(epoch * 1000).toISOString().replace(".000Z", "Z");
