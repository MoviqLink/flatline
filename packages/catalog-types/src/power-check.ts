export type PowerSignal = "demand" | "generation";

export interface PowerMeasurement {
  readonly signal: PowerSignal;
  readonly sourceId: string;
  readonly label: string;
  readonly url: string;
  readonly observedAt: number;
  readonly intervalSeconds: number;
  readonly megawatts: number;
  readonly referenceMW: number | null;
  readonly scope: "country";
}

export interface PowerCheck {
  readonly demand: PowerMeasurement | null;
  readonly generation: PowerMeasurement | null;
  readonly fresh: boolean;
  readonly evidence: PowerMeasurement | null;
}
