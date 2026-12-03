/** "10:35 UTC" from UTC epoch seconds. */
export const utcClock = (epoch: number): string =>
  `${new Date(epoch * 1000).toISOString().slice(11, 16)} UTC`;

/** "2026-12-03 10:35 UTC". */
export const utcStamp = (epoch: number): string =>
  `${new Date(epoch * 1000).toISOString().slice(0, 10)} ${utcClock(epoch)}`;
