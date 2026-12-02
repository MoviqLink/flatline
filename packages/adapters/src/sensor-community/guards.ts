// Hand-written type guards for the Sensor.Community archive and live payloads.
// Only the fields the adapter reads are checked. No schema library.
// `sensor_type`, measured values and `sensordatavalues` are never read.

export interface SensorRecord {
  sensor_id: number;
  location: number;
  lat?: number | null;
  lon?: number | null;
  country?: string | null;
  region?: string | null;
}

export interface SensorReport {
  sensor_id: number;
  timestamp: number;
}

export interface LiveReading {
  location: { id: number; country: string };
  timestamp: string;
}

const COUNTRY_CODE = /^[A-Z]{2}$/;
const REGION_ZONE = /^[A-Z]{2}-[A-Z0-9]{1,3}$/;

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isInteger(x: unknown): x is number {
  return typeof x === "number" && Number.isInteger(x);
}

/** A coordinate is a finite number, null or absent. */
function isOptionalCoordinate(x: unknown): boolean {
  return x === undefined || x === null || (typeof x === "number" && Number.isFinite(x));
}

/** A string, null or absent. The zone rules in the adapter judge the content. */
function isOptionalString(x: unknown): boolean {
  return x === undefined || x === null || typeof x === "string";
}

/** True for an upper-case ISO 3166-1 alpha-2 shaped country code. */
export function isCountryCode(x: unknown): x is string {
  return typeof x === "string" && COUNTRY_CODE.test(x);
}

/** True for a Region_Zone: country code, hyphen, one to three upper-case letters or digits. */
export function isRegionZone(x: unknown): x is string {
  return typeof x === "string" && REGION_ZONE.test(x);
}

/** One entry of the reduced sensors list. */
export function isSensorRecord(x: unknown): x is SensorRecord {
  return (
    isRecord(x) &&
    isInteger(x["sensor_id"]) &&
    isInteger(x["location"]) &&
    isOptionalCoordinate(x["lat"]) &&
    isOptionalCoordinate(x["lon"]) &&
    isOptionalString(x["country"]) &&
    isOptionalString(x["region"])
  );
}

/** One row of the reduced reports list. */
export function isSensorReport(x: unknown): x is SensorReport {
  return (
    isRecord(x) &&
    isInteger(x["sensor_id"]) &&
    typeof x["timestamp"] === "number" &&
    Number.isFinite(x["timestamp"]) &&
    Number.isInteger(x["timestamp"])
  );
}

/** One reading of the live API: `location.id`, `location.country` and a string `timestamp`. */
export function isLiveReading(x: unknown): x is LiveReading {
  if (!isRecord(x)) return false;
  const location = x["location"];
  return (
    isRecord(location) &&
    isInteger(location["id"]) &&
    typeof location["country"] === "string" &&
    typeof x["timestamp"] === "string"
  );
}
