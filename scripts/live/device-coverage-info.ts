export const DEVICE_SOURCES = {
  "awc-metar": {
    label: "Reference airport weather stations",
    creditLine: "Data: NOAA/NWS Aviation Weather Center",
    rule:
      "One public reference airport per watched country. Reporting: a weather report within 90 minutes. " +
      "Alternate power and communications are possible. These counts are outside the detector.",
  },
  opensensemap: {
    label: "openSenseMap environmental sensors",
    creditLine: "Data: openSenseMap / senseBox (PDDL 1.0)",
    rule:
      "Fixed sensor boxes grouped by country. Reporting: a measurement within one hour. Listed boxes can be inactive. " +
      "Power supply varies by installation. These counts are outside the detector.",
  },
} as const;

export type CoverageSource = keyof typeof DEVICE_SOURCES;

export const AIRPORTS: Readonly<Record<string, string>> = {
  AT: "LOWW",
  BE: "EBBR",
  BG: "LBSF",
  CH: "LSZH",
  CY: "LCLK",
  CZ: "LKPR",
  DE: "EDDF",
  DK: "EKCH",
  EE: "EETN",
  ES: "LEMD",
  FI: "EFHK",
  FR: "LFPG",
  GB: "EGLL",
  GR: "LGAV",
  HR: "LDZA",
  HU: "LHBP",
  IE: "EIDW",
  IT: "LIRF",
  LT: "EYVI",
  LU: "ELLX",
  LV: "EVRA",
  NL: "EHAM",
  NO: "ENGM",
  PL: "EPWA",
  PT: "LPPT",
  RO: "LROP",
  SE: "ESSA",
  SI: "LJLJ",
  SK: "LZIB",
  US: "KJFK",
};
