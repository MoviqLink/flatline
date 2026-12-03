// The family names a visitor reads. The ids are kept in data-family and in the bundle.
const NAMES: Readonly<Record<string, string>> = {
  "ripe-atlas-probes": "Internet probes",
  "citizen-sensors": "Air sensors",
  radio: "Radio receivers",
};

/** The name of a witness family. An unknown id is shown as it is. */
export const familyName = (id: string): string => NAMES[id] ?? id;
