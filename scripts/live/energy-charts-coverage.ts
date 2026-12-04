import { WITNESS_REGISTRY } from "@flatline/adapters";

// National public-power feeds have their own coverage. These v2 feeds were checked
// independently of the Continental Europe frequency measurement.
const V2_POWER = new Set(["BG", "CY", "EE", "FI", "IE", "LT", "LV", "NO", "SE"]);
const V1_POWER = new Set([
  "AL",
  "AT",
  "BA",
  "BE",
  "CH",
  "CZ",
  "DE",
  "ES",
  "FR",
  "GR",
  "HR",
  "HU",
  "IT",
  "LU",
  "ME",
  "MK",
  "NL",
  "PL",
  "PT",
  "RO",
  "RS",
  "SI",
  "SK",
]);

export const energyChartsZones = (zones: readonly string[]): string[] =>
  zones.filter((z) => V1_POWER.has(z) || V2_POWER.has(z));

export const powerApiPath = (zone: string): string =>
  V2_POWER.has(zone) ? "/v2/public_power" : "/public_power";

export const energyChartsFrequencyZones = (zones: readonly string[]): string[] => {
  const ec = WITNESS_REGISTRY.find((e) => e.id === "energy-charts");
  const covered = ec?.signals.find((s) => s.signal === "frequency")?.servesZones ?? [];
  return zones.filter((z) => covered.includes(z));
};

export function energyChartsServes(zone: string): boolean {
  return V1_POWER.has(zone) || V2_POWER.has(zone) || energyChartsFrequencyZones([zone]).length > 0;
}

/** Alternate the slower national feeds; the fast core and frequency keep their own rates. */
export function scheduledPowerZones(zones: readonly string[], end: number): string[] {
  const phase = Math.floor(end / (15 * 60)) % 2;
  const slower = [...V2_POWER];
  return energyChartsZones(zones).filter((z) => {
    const index = slower.indexOf(z);
    return index < 0 || index % 2 === phase;
  });
}
