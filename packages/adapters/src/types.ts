/**
 * A zone, in upper case: an ISO 3166-1 alpha-2 country code, or a Region_Zone
 * (country code, a hyphen, then one to three upper-case letters or digits).
 */
export type Zone = string;

/** Autonomous system number, or null when the source did not give one. */
export type Network = number | null;

export interface DeviceRecord {
  deviceId: string;
  zone: Zone;
  network: Network;
  lat: number | null;
  lon: number | null;
  isAnchor: boolean;
}

export interface Population {
  zone: Zone;
  count: number;
  devices: readonly DeviceRecord[];
}

export interface DeviceEvent {
  /** UTC epoch seconds. */
  t: number;
  deviceId: string;
  zone: Zone;
  network: Network;
  kind: "up" | "down";
}

export interface DeviceWitness {
  kind: "device";
  populations: readonly Population[];
  events: readonly DeviceEvent[];
}

export interface LevelSeries {
  kind: "regular";
  zone: Zone;
  signal: string;
  from: number;
  step: number;
  values: readonly (number | null)[];
}

export interface IrregularPoint {
  t: number;
  /** Null when the source did not publish a value. Never read as zero. */
  value: number | null;
}

export interface IrregularSeries {
  kind: "irregular";
  zone: Zone;
  signal: string;
  points: readonly IrregularPoint[];
}

export interface LevelWitness {
  kind: "level";
  series: readonly (LevelSeries | IrregularSeries)[];
}

export interface HeartbeatReport {
  /** UTC epoch seconds. */
  t: number;
  deviceId: string;
}

export interface HeartbeatWitness {
  kind: "heartbeat";
  devices: readonly DeviceRecord[];
  reports: readonly HeartbeatReport[];
}

/**
 * Optional context for an adapter call. Callers that know the HTTP status of
 * the response pass it. When it is absent the adapter examines the payload only.
 */
export interface AdapterContext {
  httpStatus?: number;
}

/** Named skip reason, defined per adapter. */
export type SkipReason = string;

export interface SkipReport {
  read: number;
  kept: number;
  skipped: number;
  byReason: Readonly<Record<SkipReason, number>>;
}

export type AdapterErrorCode = "malformed" | "unexpected_shape" | "source_error";

export interface AdapterError {
  code: AdapterErrorCode;
  message: string;
}

export interface AdapterSuccess<W extends DeviceWitness | LevelWitness | HeartbeatWitness> {
  ok: true;
  witness: W;
  skipReport: SkipReport;
}

export interface AdapterFailure {
  ok: false;
  error: AdapterError;
}

export type AdapterResult<W extends DeviceWitness | LevelWitness | HeartbeatWitness> =
  AdapterSuccess<W> | AdapterFailure;
