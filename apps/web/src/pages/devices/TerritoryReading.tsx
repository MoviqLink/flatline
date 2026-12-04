import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";
import { displayAreaCount, type territoryAreas } from "./territory-area.js";

export function TerritoryReading(props: {
  readonly reading: ReturnType<typeof territoryAreas>;
  readonly bins: readonly number[];
  readonly index: number;
  readonly onIndex: (i: number) => void;
}): ReactElement {
  const { t } = useLanguage();
  const { reading, index, bins } = props;
  const bin = bins[index];
  return (
    <div className="territory-time" aria-label={t("RIPE Atlas area observations")}>
      {bin !== undefined && (
        <label className="territory-control">
          {t("RIPE Atlas reading")} <output>{utcStamp(bin)}</output>
          {bins.length > 1 && (
            <input
              type="range"
              min={0}
              max={bins.length - 1}
              value={index}
              aria-valuetext={utcStamp(bin)}
              onChange={(event) => props.onIndex(Number(event.target.value))}
            />
          )}
        </label>
      )}
      {reading.layer.cells.length > 0 ? (
        <details className="fold">
          <summary>{t("Read the area counts")}</summary>
          <ul className="rows">
            {reading.layer.cells.map((cell) => (
              <li key={cell.cellId}>
                {t("Area {cell}: {previous} → {current} reporting", {
                  cell: cell.cellId,
                  previous: displayAreaCount(reading.layer.previous?.get(cell.cellId)),
                  current: displayAreaCount(reading.layer.current?.get(cell.cellId)),
                })}
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="small">{t("No comparable probe areas at this time.")}</p>
      )}
      {reading.groups.length > 0 && reading.time !== null && reading.previousAt !== null && (
        <p className="territory-coincident">
          {t("Simultaneous connection drops in aggregate areas · {from} → {to}", {
            from: utcStamp(reading.previousAt),
            to: utcStamp(reading.time),
          })}
          {" · "}
          {t("{groups} neighbouring groups, {areas} areas with fewer probes reporting", {
            groups: reading.groups.length,
            areas: reading.groups.flat().length,
          })}
        </p>
      )}
    </div>
  );
}
