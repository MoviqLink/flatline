import { supplementarySource } from "./supplementary-devices.js";

// The family names a visitor reads. The ids are kept in data-family and in the bundle.
const NAMES: Readonly<Record<string, string>> = {
  "ripe-atlas-probes": "Internet probes",
  "citizen-sensors": "Air sensors",
  radio: "Radio receivers",
  "awc-metar": supplementarySource["awc-metar"].label,
  opensensemap: supplementarySource.opensensemap.label,
};

/** The type of observing source. Its provider is named in Credits. */
const SOURCES: Readonly<Record<string, string>> = {
  "ripe-atlas": "internet probes",
  "sensor-community": "air sensors",
  wspr: "radio receivers",
  "energy-charts": "grid figures",
  ree: "grid figures",
  rte: "grid figures",
  elexon: "grid figures",
  ioda: "internet signals",
  ripestat: "routing tables",
  "awc-metar": "airport weather stations",
  opensensemap: "environmental sensors",
};
export const sourceName = (id: string): string => SOURCES[id] ?? "other source";

/** The name of a witness family. An unknown id is shown as it is. */
export const familyName = (id: string): string => NAMES[id] ?? id;

/** What each family is, in the order of the devices page. */
export const FAMILY_NOTES: readonly {
  readonly id: string;
  readonly source: string;
  readonly shortName?: string;
  readonly what: string;
  readonly replay: boolean;
}[] = [
  {
    id: "ripe-atlas-probes",
    source: "ripe-atlas",
    what: "Small measuring boxes that volunteers keep plugged in at home and at work.",
    replay: true,
  },
  {
    id: "citizen-sensors",
    source: "sensor-community",
    what: "Air-quality sensors that people run at home.",
    replay: true,
  },
  {
    id: "radio",
    source: "wspr",
    what: "Stations of radio amateurs that report the signals they hear.",
    replay: true,
  },
  {
    id: "awc-metar",
    source: "awc-metar",
    shortName: "Weather stations",
    what: "Weather reports from public reference airports.",
    replay: false,
  },
  {
    id: "opensensemap",
    source: "opensensemap",
    shortName: "Environmental sensors",
    what: "Environmental measurements from openSenseMap sensor boxes.",
    replay: false,
  },
];
export const FAMILY_LIVE = "Live";
export const FAMILY_REPLAY_ONLY = "Replay only";
export const FAMILY_REPLAY_LINK = "See it in the replay of the Iberian blackout";
export const FAMILY_REPLAY_HREF = "/history/iberia";
