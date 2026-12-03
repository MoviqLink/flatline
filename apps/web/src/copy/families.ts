// The family names a visitor reads. The ids are kept in data-family and in the bundle.
const NAMES: Readonly<Record<string, string>> = {
  "ripe-atlas-probes": "Internet probes",
  "citizen-sensors": "Air sensors",
  radio: "Radio receivers",
};

/** The name of a witness family. An unknown id is shown as it is. */
export const familyName = (id: string): string => NAMES[id] ?? id;

/** What each family is, in the order of the devices page. */
export const FAMILY_NOTES: readonly { readonly id: string; readonly what: string }[] = [
  {
    id: "ripe-atlas-probes",
    what: "Small measuring boxes that volunteers keep plugged in at home and at work.",
  },
  { id: "citizen-sensors", what: "Air-quality sensors that people run at home." },
  { id: "radio", what: "Stations of radio amateurs that report the signals they hear." },
];
export const FAMILY_LIVE = "Live";
export const FAMILY_REPLAY_ONLY = "Replay only";
export const FAMILY_REPLAY_NOTE = "Not in the live reading yet.";
export const FAMILY_REPLAY_LINK = "See it in the replay of the Iberian blackout";
export const FAMILY_REPLAY_HREF = "/history/iberia";
