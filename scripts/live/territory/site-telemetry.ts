import type { Observation } from "./model.ts";

export type SiteMeasurement = { label: string; value: number; unit: string; at: string };

export function measurement(
  label: string,
  value: number,
  unit: string,
  observedAt: number,
): SiteMeasurement {
  return { label, value, unit, at: new Date(observedAt * 1000).toISOString() };
}

// Only use this for public station information supplied by an official operator.
export function publicPlace(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim().replace(/\s+/g, " ");
  return name.length > 0 && name.length <= 160 && !/\p{Cc}/u.test(name) ? name : undefined;
}

const metrics: Readonly<Record<string, readonly [string, string]>> = {
  temperatureC: ["Temperatura", "°C"],
  humidityPct: ["Humedad relativa", "%"],
  pressureHpa: ["Presión", "hPa"],
  pm10UgM3: ["PM10", "µg/m³"],
  pm25UgM3: ["PM2,5", "µg/m³"],
  noiseDbA: ["Nivel sonoro LAeq", "dB(A)"],
  dewPointC: ["Punto de rocío", "°C"],
  windDirectionDeg: ["Dirección del viento", "°"],
  windSpeedKt: ["Velocidad del viento", "kt"],
  windGustKt: ["Racha", "kt"],
  seaLevelPressureHpa: ["Presión a nivel del mar", "hPa"],
  visibilityStatuteMi: ["Visibilidad", "mi"],
  visibilityAtLeastStatuteMi: ["Visibilidad mínima", "mi"],
};

export function observationMeasurements(observation: Observation): SiteMeasurement[] {
  return Object.entries(observation.metrics ?? {}).flatMap(([key, value]) => {
    const spec = Object.hasOwn(metrics, key) ? metrics[key] : undefined;
    return spec && Number.isFinite(value)
      ? [measurement(spec[0], value, spec[1], observation.observedAt)]
      : [];
  });
}
