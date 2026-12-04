import type { Translate } from "../../i18n/translate.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

export function deviceKind(node: TerritoryNode, es: boolean) {
  switch (node.locationPrecision) {
    case "published-probe":
      return es ? "Sonda de conectividad" : "Connectivity probe";
    case "published-station":
      return es ? "Estación meteorológica" : "Weather station";
    case "published-sensor":
      return es ? "Sensor ambiental" : "Environmental sensor";
    default:
      return es ? "Área de observación" : "Observation area";
  }
}

export function deviceStatus(
  t: Translate,
  status: Presence,
  liveReading: boolean,
  dayPrecision: boolean,
): string {
  if (liveReading) {
    if (status === "quiet") return t("Reported disconnection");
    return t(status === "reporting" ? "Reported" : "No current reading");
  }
  if (status === "unknown") return t("No observation");
  if (status === "quiet") {
    return t(dayPrecision ? "Listed as disconnected" : "Disconnected in the interval");
  }
  return t(dayPrecision ? "Listed as connected" : "Reported");
}
