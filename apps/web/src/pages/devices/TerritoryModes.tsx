import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { TerritoryCoincidence } from "./TerritoryControls.js";
import { TerritoryInterval } from "./TerritoryInterval.js";
import type { ConnectionFrame } from "./territory-intervals.js";
import "./territory-modes.css";

const MODES = [
  ["inventory", "Probe inventory"],
  ["areas", "Aggregate areas"],
  ["events", "5-minute events"],
] as const;

export function TerritoryModes(props: {
  readonly areas: boolean;
  readonly inventory: boolean;
  readonly inventoryDate: string | null;
  readonly areaControls: ReactElement | null;
  readonly frame: ConnectionFrame | null;
  readonly frames: readonly ConnectionFrame[];
  readonly groups: readonly (readonly number[])[];
  readonly onFrame: (frame: ConnectionFrame | null) => void;
  readonly onToggleAreas: (value: boolean) => void;
}): ReactElement {
  const { t } = useLanguage();
  const current = props.areas ? "areas" : props.frame ? "events" : "inventory";
  const recentInterval = props.frames.at(-1) ?? null;

  const select = (mode: (typeof MODES)[number][0]) => {
    if (mode === current) return;
    if (mode === "areas") {
      props.onToggleAreas(true);
      return;
    }
    if (props.areas) props.onToggleAreas(false);
    props.onFrame(mode === "events" ? recentInterval : null);
  };
  return (
    <header className="territory-mode-bar">
      <div className="territory-mode-buttons" role="group" aria-label={t("Map reading mode")}>
        {MODES.filter(([mode]) => props.inventory || mode !== "inventory").map(([mode, label]) => {
          const unavailable = mode === "events" && recentInterval === null;
          return (
            <button
              type="button"
              key={mode}
              aria-pressed={mode === current}
              disabled={unavailable}
              title={unavailable ? t("No individual connection events archived.") : undefined}
              onClick={() => select(mode)}
            >
              {t(label)}
            </button>
          );
        })}
      </div>
      {current === "inventory" && props.inventoryDate !== null && (
        <p className="territory-mode-stamp">
          {t("Inventory snapshot · {time}", { time: props.inventoryDate })}
        </p>
      )}
      {current === "areas" &&
        (props.areaControls ?? (
          <p className="territory-mode-stamp">{t("No comparable probe areas at this time.")}</p>
        ))}
      {current === "events" && props.frame && (
        <div className="territory-mode-details">
          <TerritoryInterval frame={props.frame} frames={props.frames} onFrame={props.onFrame} />
          <TerritoryCoincidence
            groups={props.groups}
            previous={props.frame.from}
            at={props.frame.until}
          />
        </div>
      )}
    </header>
  );
}
