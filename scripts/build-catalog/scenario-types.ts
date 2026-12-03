// The shape of scenario/scenario.json, and the check that a scenario is one the generator accepts.

export interface ScenarioZone {
  readonly zone: string;
  readonly timeZone: string;
  readonly lat: number;
  readonly lon: number;
  readonly spreadDegrees: number;
  readonly neighbours: readonly string[];
  /** Minutes from the first zone going dark. */
  readonly darkAtMinute: number;
  /** Share of devices that fall silent; below 1, because some run on batteries. */
  readonly silentShare: number;
  readonly recoveryStartMinute: number;
  readonly recoveryMinutes: number;
  /** The internet fails and the grid demand stays normal. */
  readonly internetOnly: boolean;
  /** Normal demand of the grid witness, or null when the zone has none. */
  readonly demandMW: number | null;
  readonly devices: Readonly<Record<"ripe-atlas-probes" | "citizen-sensors" | "radio", number>>;
}

export interface Scenario {
  readonly id: string;
  readonly name: string;
  readonly seed: number;
  /** First bin of the window, aligned to 300 s; the first zone goes dark `hoursBefore` later. */
  readonly start: number;
  readonly hoursBefore: number;
  readonly hoursAfter: number;
  readonly timeZone: string;
  readonly probeCountsFrom: string;
  readonly families: {
    readonly "ripe-atlas-probes": { readonly downPerBin: number; readonly upPerBin: number };
    readonly "citizen-sensors": { readonly intervalSeconds: number; readonly missShare: number };
    readonly radio: { readonly intervalSeconds: number; readonly missShare: number };
    readonly grid: {
      readonly signal: string;
      readonly noiseShare: number;
      readonly dropPerSilentShare: number;
    };
  };
  readonly zones: readonly ScenarioZone[];
}

const share = (x: number): boolean => Number.isFinite(x) && x >= 0 && x < 1;
const whole = (x: number): boolean => Number.isInteger(x) && x >= 0;

/** null when the generator accepts the scenario, else the reason. */
export function scenarioProblem(s: Scenario): string | null {
  if (s.start % 300 !== 0) return "start is not aligned to 300 s";
  if (!whole(s.hoursBefore) || !whole(s.hoursAfter) || s.hoursBefore + s.hoursAfter === 0) {
    return "hoursBefore and hoursAfter must be whole hours";
  }
  if (!s.name.startsWith("Simulation")) return "the name must start with Simulation";
  const seen = new Set<string>();
  for (const z of s.zones) {
    if (seen.has(z.zone)) return `zone ${z.zone} appears twice`;
    seen.add(z.zone);
    if (!share(z.silentShare)) return `${z.zone}: silentShare must be in [0, 1)`;
    if (z.recoveryStartMinute < z.darkAtMinute || z.recoveryMinutes <= 0)
      return `${z.zone}: recovery`;
    for (const n of Object.values(z.devices)) if (!whole(n)) return `${z.zone}: device count`;
    if (z.demandMW !== null && !(z.demandMW > 0)) return `${z.zone}: demandMW`;
  }
  return null;
}
