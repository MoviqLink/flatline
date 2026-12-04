import type { TokenName } from "./tokens";

/** Every text-on-background token pair the stylesheets use. `--stale` is never used for text. */
export const TEXT_PAIRS: ReadonlyArray<readonly [text: TokenName, background: TokenName]> = [
  ["--ink", "--night"],
  ["--ink", "--panel"],
  ["--ink-soft", "--night"],
  ["--ink-soft", "--panel"],
  ["--light", "--night"],
  ["--light", "--panel"],
  ["--confirmed", "--night"],
  ["--confirmed", "--panel"],
  ["--watch", "--night"],
  ["--watch", "--panel"],
  ["--signal", "--night"],
  ["--signal", "--panel"],
  ["--ink", "--card"],
  ["--ink-soft", "--card"],
  ["--light", "--card"],
  ["--signal", "--card"],
  ["--watch", "--card"],
  ["--confirmed", "--card"],
  ["--stable", "--night"],
  ["--stable", "--card"],
  ["--night", "--light"],
];
