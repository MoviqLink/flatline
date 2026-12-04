export const supplementarySource = {
  "awc-metar": {
    label: "Reference airport weather stations",
    credit: "Data: NOAA/NWS Aviation Weather Center",
    licence: "U.S. public domain unless otherwise indicated",
  },
  opensensemap: {
    label: "openSenseMap environmental sensors",
    credit: "Data: openSenseMap / senseBox (PDDL 1.0)",
    licence: "Public Domain Dedication and License 1.0",
  },
} as const;

export function isSupplementary(id: string): id is keyof typeof supplementarySource {
  return Object.hasOwn(supplementarySource, id);
}
