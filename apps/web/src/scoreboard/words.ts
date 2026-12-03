// Fixed words of the scoreboard page. No figure is typed here. The one digit in this file is part of
// the label the validation rules prescribe for a bound that is not a measurement.
export const UPPER_BOUND_LABEL = "95 % upper bound";
export const BOUNDED_NOT_VERIFIED_LABEL = "bounded but not verified";
export const LOADING_SCOREBOARD = "Loading the scoreboard";
export const METHOD_UNAVAILABLE = "The method text is not available yet";
export const METHOD_LINK_TEXT = "Full method (docs/METHOD.md)";
export const METHOD_HREF = "docs/METHOD.md";
export const NO_ROWS = "No rows in the file";
export const NOT_RECORDED = "not recorded";
export const CONTROL_HOURS_LABEL = "Control zone-hours";
export const CONTROL_HOURS_MISSING = "Control zone-hours not on record";
export const GATE_LABEL = "Gate status";
export const HASH_LABEL = "Settings hash";

/** "eventsDetected" becomes "Events detected". */
export function humanize(key: string): string {
  const spaced = key
    .replace(/([A-Z])/g, (c) => " " + c)
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export const ABSENT = "absent from the file";
export const UPPER_LIMIT_LABEL = "upper limit";
export const ALARMS_LABEL = "alarms";
export const ZONE_HOURS_LABEL = "zone-hours";
export const VERDICT_TITLE = "False-alarm target";
export const EVENTS_TITLE = "Events";
export const MISSED_TITLE = "Not detected, or watch only";
export const MISSED_NONE = "Every event reached confirmed";
export const LEVEL_MISSED = "not detected";
export const LEVEL_WATCH_ONLY = "watch only";
export const SECONDS_UNIT = "s";
export const ENTRIES_WORD = "entries";
