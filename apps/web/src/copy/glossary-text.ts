// The one file with the plain-word explanations of the terms of the method.
export const GLOSSARY = {
  watch: "Watch: something is wrong; not yet confirmed.",
  confirmed: "Confirmed: independent witnesses agree.",
  darkShare:
    "Dark share: the fraction of devices that are silent. Some always are; what counts is a sudden rise.",
  blocks: "Independent blocks: groups of witnesses that share no cause of failure.",
} as const;

/** Under the chart of the dark share, in the detail of a zone. */
export const DARK_SHARE_WHAT =
  "The estimated share of this zone's devices that are silent. With very few devices the estimate is cautious and never reaches zero.";
export const REAL_TIME_LINE = "Solid line: the estimate made at each moment.";
export const LATER_LINE =
  "Dashed line: the same estimate made again later, with everything known since. It is shown beside the first and never replaces it.";

export type GlossaryTerm = keyof typeof GLOSSARY;
