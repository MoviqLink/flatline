export const radio = {
  "Level: normal. No evidence of an outage.": "Estado normal. Sin indicios de una incidencia.",
  "Level: watch. Something is wrong; not yet confirmed.":
    "En vigilancia. Hay indicios de una incidencia por confirmar.",
  "Level: confirmed. Independent witnesses agree.":
    "Incidencia confirmada. Coinciden fuentes independientes.",
  "Kind: electrical, a power failure.": "Tipo: fallo del suministro eléctrico.",
  "Kind: internet disruption only.": "Tipo: incidencia de internet.",
  "Kind: cause undetermined.": "Tipo: causa por determinar.",
  "recorded replay": "repetición histórica",
  "simulation, not a real event": "simulación de un suceso ficticio",
  "live reading": "lectura en vivo",
  ", provisional: late data may still change it":
    ", resultado inicial sujeto a los datos que lleguen después",
  "Format 1, {origin}{provisional}.": "Formato 1, {origin}{provisional}.",
  "Zone: {name} ({token}).": "Zona: {name} ({token}).",
  "Time of the reading: {time}.": "Hora de la lectura: {time}.",
  "No witness has data here.": "No hay fuentes con datos en esta zona.",
  "Recovery has started: the dark share is below half its peak.":
    "Comienza la recuperación. La proporción de dispositivos sin señal ha bajado a menos de la mitad del pico.",
  "Since {time}.": "Desde {time}.",
  "Probability of an outage: {value}.": "Probabilidad de incidencia: {value}.",
  "Dark share: {value}, the estimated fraction of devices that are silent.":
    "Proporción estimada de dispositivos sin señal: {value}.",
  "Dark share interval: unbounded below, up to {value}.":
    "Intervalo para la proporción sin señal: hasta {value}, sin límite inferior.",
  "Dark share interval: {low} to {high}.":
    "Intervalo para la proporción sin señal: de {low} a {high}.",
  "Independent blocks that support it: {count}.":
    "Grupos de fuentes independientes que respaldan el resultado: {count}.",
  "Not part of an answer line.": "Campo ajeno a la línea de respuesta.",
} as const;
