/**
 * Radio_Settings: every fixed number of the gateway, with its kind and its meaning.
 * No other module of the gateway states these numbers.
 */
export type SettingKind = "assumption" | "derived" | "measured";

export interface Setting<T> {
  readonly value: T;
  readonly kind: SettingKind;
  readonly meaning: string;
}

export const RADIO_SETTINGS = {
  maxInputBytes: {
    value: 512,
    kind: "assumption",
    meaning:
      "Longest input line, in UTF-8 bytes, that is parsed. A longer line is answered as not understood.",
  },
  perSenderMaxReplies: {
    value: 20,
    kind: "assumption",
    meaning: "Reply lines one sender may receive inside perSenderWindowSeconds.",
  },
  perSenderWindowSeconds: {
    value: 600,
    kind: "assumption",
    meaning: "Length of the sliding window of the per-sender limit, in seconds.",
  },
  stationMaxReplies: {
    value: 120,
    kind: "assumption",
    meaning:
      "Reply lines the whole station writes inside stationWindowSeconds. Duty-cycle rules were not checked.",
  },
  stationWindowSeconds: {
    value: 600,
    kind: "assumption",
    meaning: "Length of the sliding window of the station limit, in seconds.",
  },
  maxCachedAnswerSeconds: {
    value: 3600,
    kind: "assumption",
    meaning:
      "Oldest cached answer the gateway repeats when its source is unreachable. Older ones give only their age.",
  },
  cacheMaxEntries: {
    value: 64,
    kind: "assumption",
    meaning:
      "Most distinct queries whose last answer is kept in memory for the unreachable case. Never written out.",
  },
  apiTimeoutSeconds: {
    value: 10,
    kind: "assumption",
    meaning: "How long the API client waits for the deployment before it counts as unreachable.",
  },
  stateRefreshSeconds: {
    value: 60,
    kind: "derived",
    // The live reading changes every 15 minutes, so a copy a minute old is as good as a new one.
    meaning: "Age at which the API client asks for the state file again.",
  },
} as const satisfies Record<string, Setting<number>>;

/** The four numbers the Rate_Limiter reads. */
export interface RateLimiterSettings {
  readonly perSenderMaxReplies: number;
  readonly perSenderWindowSeconds: number;
  readonly stationMaxReplies: number;
  readonly stationWindowSeconds: number;
}

export const DEFAULT_RATE_LIMITS: RateLimiterSettings = {
  perSenderMaxReplies: RADIO_SETTINGS.perSenderMaxReplies.value,
  perSenderWindowSeconds: RADIO_SETTINGS.perSenderWindowSeconds.value,
  stationMaxReplies: RADIO_SETTINGS.stationMaxReplies.value,
  stationWindowSeconds: RADIO_SETTINGS.stationWindowSeconds.value,
};
