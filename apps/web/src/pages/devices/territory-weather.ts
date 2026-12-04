import type { Language } from "../../i18n/translate.js";

const quality = {
  corrected: { en: "corrected report", es: "parte corregido" },
  automaticReport: { en: "automatic report", es: "parte automático" },
  automaticStation: { en: "automatic station", es: "estación automática" },
  maintenance: { en: "maintenance flag", es: "aviso de mantenimiento" },
  providerNoSignalFlag: {
    en: "provider flag: no signal",
    es: "aviso del proveedor de señal ausente",
  },
  lightningSensorOff: { en: "lightning sensor off", es: "sensor de rayos apagado" },
  freezingRainSensorOff: { en: "freezing rain sensor off", es: "sensor de lluvia helada apagado" },
  presentWeatherSensorOff: {
    en: "present weather sensor off",
    es: "sensor de tiempo presente apagado",
  },
} as const;

type Flag = keyof typeof quality;
export type WeatherReport = {
  readonly type: "METAR" | "SPECI";
  readonly flags: readonly Flag[];
};

export function readWeather(value: unknown): WeatherReport | undefined {
  if (typeof value !== "object" || value === null || !("type" in value)) return undefined;
  if (value.type !== "METAR" && value.type !== "SPECI") return undefined;
  const flags: unknown = "flags" in value ? value.flags : undefined;
  return {
    type: value.type,
    flags: Array.isArray(flags)
      ? (flags as unknown[]).filter(
          (flag): flag is Flag => typeof flag === "string" && Object.hasOwn(quality, flag),
        )
      : [],
  };
}

export function weatherLabel(report: WeatherReport, language: Language): string {
  return [report.type, ...report.flags.map((flag) => quality[flag][language])].join(" · ");
}
