export type LiteLanguage = "en" | "es";
export type LiteTranslate = (text: string) => string;

const spanish: Readonly<Record<string, string>> = {
  "Flatline home": "Inicio de Flatline",
  "Flatline · Text version": "Flatline · Versión de texto",
  "Live reading": "Lectura en vivo",
  "Text version for slow connections. Check the latest reading and its time by country.":
    "Versión de texto para conexiones lentas. Consulta el estado y la hora de la última lectura por país.",
  "If this time is more than 45 minutes old, the reading is stale.":
    "La lectura se considera antigua a partir de los 45 minutos.",
  "Above normal": "Incidencias en vigilancia o confirmadas",
  "Other zones": "Otros países",
  "All zones": "Todos los países",
  "None.": "Ninguno.",
  none: "sin dato",
  Normal: "Normal",
  Watch: "En vigilancia",
  Confirmed: "Confirmada",
  "No reading": "Sin lectura",
  "No reading: no witness answered for this zone. This is not a normal reading.":
    "Las fuentes no respondieron para este país. Se desconoce el estado actual.",
  "No outage signal in the last reading.": "La última lectura no mostró señales de un corte.",
  "Possible incident. Cause unconfirmed.": "Posible incidencia. Causa sin confirmar.",
  "Power outage confirmed.": "Corte eléctrico confirmado.",
  "Internet disruption confirmed.": "Interrupción de internet confirmada.",
  "Disruption confirmed, cause undetermined.": "Interrupción confirmada de causa desconocida.",
  "Recovery has started.": "Ha comenzado la recuperación.",
  "Devices reporting now": "Dispositivos que informan",
  "Internet probes": "Sondas de internet",
  "Air sensors": "Sensores de aire",
  "Radio receivers": "Receptores de radio",
  "Reference airport weather stations": "Estaciones meteorológicas de aeropuertos de referencia",
  "openSenseMap environmental sensors": "Sensores ambientales de openSenseMap",
  "Probability of an outage": "Probabilidad de corte",
  "Estimated dark share": "Proporción estimada de dispositivos sin señal",
  Interval: "Intervalo",
  unbounded: "sin límite",
  Since: "Desde",
  "not applicable.": "no procede.",
  Witnesses: "Fuentes de la estimación",
  "Supporting blocks": "Grupos de fuentes que respaldan la estimación",
  "Missing witnesses": "Fuentes que no respondieron",
  Reading: "Lectura",
  "Time of the reading": "Hora de la lectura",
  Generated: "Generada el",
  Line: "Línea de radio (formato de transmisión)",
  "no line": "Sin línea",
  Sources: "Fuentes y créditos",
  measured: "observación directa",
  inferred: "estimación",
  reference: "referencia",
  ratio: "proporción",
  of: "de",
  to: "a",
};

export const liteTranslator =
  (language: LiteLanguage): LiteTranslate =>
  (text) =>
    language === "es" && Object.hasOwn(spanish, text) ? spanish[text]! : text;
