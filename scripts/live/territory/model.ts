export const sources = {
  "awc-metar": {
    id: "awc-metar",
    label: "NOAA/NWS Aviation Weather Center",
    url: "https://aviationweather.gov/data/api/",
    license: "U.S. public domain unless annotated otherwise",
  },
  opensensemap: {
    id: "opensensemap",
    label: "openSenseMap / senseBox",
    url: "https://sensebox.github.io/en/osem",
    license: "PDDL 1.0",
  },
  "ripe-atlas": {
    id: "ripe-atlas",
    label: "RIPE Atlas (RIPE NCC)",
    url: "https://atlas.ripe.net/",
    license: "RIPE Atlas Service Terms and Conditions",
  },
  "sensor-community": {
    id: "sensor-community",
    label: "Sensor.Community",
    url: "https://sensor.community/",
    license: "DbCL 1.0 / ODbL",
  },
  wspr: {
    id: "wspr",
    label: "wspr.live, from WSPRnet reports",
    url: "https://wspr.live/",
    license: "Non-commercial use under source terms",
  },
} as const;

export type SourceId = keyof typeof sources;
export type Status = "reporting" | "quiet";
export type Location = {
  id: string;
  countryCode: string;
  sourceId: SourceId;
  family: "metar" | "ripe-atlas-probe" | Exclude<SourceId, "awc-metar">;
  label?: string;
  latitude: number;
  longitude: number;
  locationPrecision:
    "published-station" | "published-probe" | "published-sensor" | "approximate-cell";
  precisionKm: number | null;
  coordinateStepDegrees?: number;
};

export type ArchiveWindow = { startAt: number; endAt: number };

export type Observation = {
  observedAt: number;
  metrics: Record<string, number>;
  status?: Status;
  windowStartAt?: number;
  timePrecision?: "day";
  capturedAt?: number;
  position?: { latitude: number; longitude: number };
  archiveWindow?: ArchiveWindow;
  archiveWindows?: ArchiveWindow[];
};

export type Entry = Location & { observation: Observation };
export type Row = Readonly<Record<string, unknown>>;

export const isRow = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !Array.isArray(value);
export const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : []);
export const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export function epoch(value: unknown): number | null {
  const numeric = typeof value === "string" ? Math.floor(Date.parse(value) / 1000) : value;
  return finite(numeric) && Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

export const inRange = (value: unknown, limit: number): value is number =>
  finite(value) && Math.abs(value) <= limit;
