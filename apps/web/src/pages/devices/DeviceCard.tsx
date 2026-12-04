import type { ReactElement } from "react";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useCountryRegions, regionAt } from "./country-regions.js";
import { archiveTime } from "./territory-layout.js";
import { measures } from "./territory-observations.js";
import { deviceKind, deviceStatus } from "./device-labels.js";
import { recordedLosses } from "./node-outages.js";
import type { TerritoryNode, Presence } from "./territory-types.js";

function clock(at: number) {
  return new Date(at * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";
}
export function DeviceCard({
  node,
  zone,
  status,
  at,
  until,
  liveReading = false,
  close,
}: {
  node: TerritoryNode;
  zone: string;
  status: Presence;
  at: number | null;
  until: number | null;
  liveReading?: boolean;
  close: () => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const es = language === "es";
  const regions = useCountryRegions(zone);
  const region = regionAt(regions, node.longitude, node.latitude, language);
  const sample = [...node.observations].reverse().find((s) => s.observedAt === at);
  const latest = node.observations.at(-1);
  const kind =
    liveReading &&
    node.locationPrecision === "published-sensor" &&
    node.sourceId !== "sensor-community"
      ? t("Device")
      : deviceKind(node, es);
  const name = node.label || kind;
  const losses = recordedLosses(node).filter((event) => until === null || event.from < until);
  const label = (en: string, spanish: string) => (es ? spanish : en);
  const text = deviceStatus(t, status, liveReading, sample?.timePrecision === "day");
  const precision =
    node.locationPrecision === "published-station"
      ? label("Published station location", "Ubicación publicada de la estación")
      : label("Approximate public location", "Ubicación pública aproximada");
  return (
    <aside
      className="atlas-card"
      aria-label={label("Device details", "Ficha del dispositivo")}
      aria-live="polite"
    >
      <button
        className="atlas-close"
        type="button"
        aria-label={label("Close details", "Cerrar ficha")}
        onClick={close}
      >
        ×
      </button>
      <p className="atlas-place">
        {[region, zoneName(zone, language)].filter(Boolean).join(" · ")}
      </p>
      <h3>{name}</h3>
      {node.label && <p>{kind}</p>}
      <dl>
        <dt>{label("Device ID", "Identificador del nodo")}</dt>
        <dd>
          <code>{node.id}</code>
        </dd>
        <dt>{precision}</dt>
        <dd>
          {node.latitude}°, {node.longitude}°
        </dd>
        <dt>
          {liveReading
            ? t("Current device status")
            : label("Status at the selected time", "Estado en el momento seleccionado")}
        </dt>
        <dd data-state={status}>
          <b>●</b> {text}
          {!liveReading && at !== null && (
            <> · {sample?.timePrecision === "day" ? archiveTime([node], at) : clock(at)}</>
          )}
        </dd>
        <dt>
          {liveReading
            ? t("Last monitor observation")
            : label("Last archived observation", "Última observación archivada")}
        </dt>
        <dd>
          {liveReading ? (
            <time dateTime={new Date(node.lastObservedAt * 1000).toISOString()}>
              {clock(node.lastObservedAt)}
            </time>
          ) : (
            archiveTime([node], node.lastObservedAt)
          )}
        </dd>
        {(until !== null ? sample : latest) &&
          Object.entries((until !== null ? sample : latest)!.metrics).map(([key, value]) =>
            measures[key] ? <dd key={key}>{t(measures[key], { value })}</dd> : null,
          )}
      </dl>
      {losses.length > 0 && (
        <details open>
          <summary>
            {label("Recorded signal losses", "Pérdidas de señal registradas")} ({losses.length})
          </summary>
          <ul>
            {losses.map(({ from, until: end }) => (
              <li key={from}>
                {clock(from)}
                <br />
                {end !== null && (until === null || end < until)
                  ? label("Recovered", "Recuperación") +
                    " · " +
                    clock(end) +
                    " · " +
                    (end - from) +
                    " s"
                  : label(
                      "Recovery unobserved in this window",
                      "Sin recuperación registrada en esta ventana",
                    )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </aside>
  );
}
