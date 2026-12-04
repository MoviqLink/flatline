/**
 * Node_Settings: every fixed number of the node program, with its kind and its meaning.
 * No other module of the node states these numbers.
 */
export type SettingKind = "assumption" | "derived" | "measured";

export interface Setting<T> {
  readonly value: T;
  readonly kind: SettingKind;
  readonly meaning: string;
}

export const NODE_SETTINGS = {
  beatSeconds: {
    value: 600,
    kind: "assumption",
    meaning:
      "Seconds between Beat_Reports while the reading does not change. Ten minutes keeps a node visible as a witness at a low report rate.",
  },
  debounceReads: {
    value: 3,
    kind: "assumption",
    meaning:
      "Consecutive reads that must show a new reading before a change is reported. It hides contact bounce and one-off glitches.",
  },
  queueMaxReports: {
    value: 200,
    kind: "assumption",
    meaning:
      "Most undelivered reports kept on disk. At one beat per ten minutes, 200 reports cover about 33 hours of outage.",
  },
  retryBackoffSeconds: {
    value: 30,
    kind: "assumption",
    meaning: "Seconds to wait between two delivery attempts of the same report.",
  },
  pollSeconds: {
    value: 10,
    kind: "assumption",
    meaning:
      "Seconds to wait after a poll of a power file, command or local UPS. With three debounced reads, a change is confirmed in about thirty seconds. Stdin gives one read per line and does not use it.",
  },
  nutTimeoutSeconds: {
    value: 3,
    kind: "assumption",
    meaning: "Maximum wait for one local NUT status response before the reading is unknown.",
  },
  nutJournalMaxEvents: {
    value: 200,
    kind: "assumption",
    meaning:
      "Most local UPS transfer events retained in the journal, including the initial known state if it still fits.",
  },
  nutStatusMaxBytes: {
    value: 1024,
    kind: "assumption",
    meaning: "Maximum bytes accepted from the single NUT status variable.",
  },
  deliverTimeoutSeconds: {
    value: 10,
    kind: "assumption",
    meaning:
      "Seconds to wait for the receiver before an attempt counts as a network error and the report stays queued.",
  },
  zoneCellMaxChars: {
    value: 4,
    kind: "assumption",
    meaning:
      "Most characters of the cell identifier after the country code. Short on purpose, so a street or a place name cannot fit.",
  },
} as const satisfies Record<string, Setting<number>>;
