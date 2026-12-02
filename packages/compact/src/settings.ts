/**
 * Line_Settings: every fixed number of the compact package, with its kind and
 * its meaning. No other module states these numbers.
 */
export type SettingKind = "assumption" | "derived" | "measured";

export interface Setting<T> {
  readonly value: T;
  readonly kind: SettingKind;
  readonly meaning: string;
}

export const LINE_SETTINGS = {
  longLineMaxBytes: {
    value: 200,
    kind: "assumption",
    meaning: "Text budget of a mesh-radio frame, taken from the brief. Not checked.",
  },
  shortLineMaxBytes: {
    value: 67,
    kind: "assumption",
    meaning: "Text limit of one packet-radio message, taken from the brief. Not checked.",
  },
  shortExcludedCharacters: {
    value: ["|", "~", "{"],
    kind: "assumption",
    meaning: "Characters kept out of the short line, taken from the brief. Not checked.",
  },
  maxQueryCharacters: {
    value: 64,
    kind: "derived",
    meaning:
      "Longest typed query read. The longest valid one, XX-999 CREDITS, is 14; the rest is slack.",
  },
  formatVersion: {
    value: 1,
    kind: "assumption",
    meaning: "First shipped version of the Answer_Line grammar.",
  },
} as const satisfies Record<string, Setting<unknown>>;
