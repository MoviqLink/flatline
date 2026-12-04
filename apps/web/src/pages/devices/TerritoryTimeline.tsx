import { deviceKind } from "./device-labels.js";
import { regionAt, useCountryRegions } from "./country-regions.js";
import { archiveTimes, measures } from "./territory-observations.js";
import { weatherLabel } from "./territory-weather.js";
import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";
import type { Presence, TerritoryNode } from "./territory-types.js";
import { presenceAt, archiveTime } from "./territory-layout.js";

const labels: Readonly<Record<Presence, string>> = {
  reporting: "Reported",
  quiet: "Stopped reporting",
  unknown: "No observation",
};
export function TerritoryTimeline(props: {
  readonly zone: string;
  readonly nodes: readonly TerritoryNode[];
  readonly node: TerritoryNode;
  readonly at: number | null;
  readonly cutoffAt: number | null;
  readonly onTime: (at: number) => void;
  readonly onNode: (id: string) => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const { node, at } = props;
  const regions = useCountryRegions(props.zone);
  const times = archiveTimes([node]);
  const status = presenceAt(node, at);
  const observed = [...node.observations].reverse().find((item) => item.observedAt === at);
  const point =
    observed?.position ?? (observed?.metrics["atlasConnected"] === undefined ? node : null);
  const region =
    point !== null ? regionAt(regions, point.longitude, point.latitude, language) : null;
  const first = times[0] ?? 0;
  const last = times.at(-1) ?? first;
  const position = (time: number) =>
    12 + 496 * (last === first ? 0.5 : (time - first) / (last - first));
  const index = at === null ? -1 : times.indexOf(at);
  const knownTime = (time: number) => archiveTime([node], time);
  return (
    <div className="territory-time" aria-label={t("Device observations")}>
      <div className="territory-controls">
        <label>
          {t("Station or area")}
          <select value={node.id} onChange={(event) => props.onNode(event.target.value)}>
            {props.nodes.map((item) => (
              <option value={item.id} key={item.id}>
                {item.label ?? deviceKind(item, language === "es") + " · " + item.id.slice(-6)}
              </option>
            ))}
          </select>
        </label>
        {times.length > 1 && (
          <label>
            {t("Device observation")}
            <input
              type="range"
              min={0}
              max={times.length - 1}
              value={Math.max(0, index)}
              aria-valuetext={at === null ? undefined : knownTime(at)}
              onChange={(event) => props.onTime(times[Number(event.target.value)]!)}
            />
          </label>
        )}
      </div>
      {times.length > 0 && (
        <>
          <svg
            className="territory-timeline"
            viewBox="0 0 520 30"
            role="img"
            aria-label={t("Recorded times for this station or area")}
          >
            <line x1="12" x2="508" y1="15" y2="15" />
            {times.map((time) => (
              <circle
                key={time}
                cx={position(time)}
                cy={15}
                r={time === at ? 5 : 3}
                data-state={presenceAt(node, time)}
                data-explicit={presenceAt(node, time) === "quiet"}
              >
                <title>
                  {knownTime(time)} · {t(labels[presenceAt(node, time)])}
                </title>
              </circle>
            ))}
          </svg>
          <p className="small">
            {knownTime(first)} → {knownTime(last)}
          </p>
        </>
      )}
      <p className="small" aria-live="polite">
        {region && <strong>{region} · </strong>}
        {at === null
          ? t("No observation")
          : `${knownTime(at)} · ${
              observed?.metrics["inventoryConnected"] !== undefined
                ? t(
                    observed.metrics["inventoryConnected"] === 1
                      ? "Listed as connected"
                      : "Listed as disconnected",
                  )
                : t(labels[status])
            }`}
        {observed?.weather && ` · ${weatherLabel(observed.weather, language)}`}
        {observed?.capturedAt !== undefined &&
          ` · ${t("Source captured at {time}", { time: utcStamp(observed.capturedAt) })}`}
        {observed &&
          Object.entries(observed.metrics).map(([key, value]) =>
            measures[key] ? <span key={key}> · {t(measures[key], { value })}</span> : null,
          )}
      </p>
      <p className="small">
        {t("Last observation: {time}", { time: knownTime(node.lastObservedAt) })}
        {node.cadenceSeconds
          ? ` · ${t("Source cadence: {minutes} min", { minutes: node.cadenceSeconds / 60 })}`
          : ""}
        {props.cutoffAt === null
          ? ""
          : ` · ${t("Archive cut-off: {time}", { time: utcStamp(props.cutoffAt) })}`}
      </p>
    </div>
  );
}
