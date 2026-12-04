import { COINCIDENCE_KM } from "./territory-coincidence.js";
import type { TerritoryNavigation } from "./territory-navigation.js";
import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";

export function TerritoryCamera(
  props: TerritoryNavigation & { readonly canFitAll: boolean },
): ReactElement {
  const { t } = useLanguage();
  const buttons = [
    { icon: "+", label: "Zoom in", action: () => props.zoom(1) },
    { icon: "−", label: "Zoom out", action: () => props.zoom(-1) },
    { icon: "←", label: "Turn left", action: () => props.turn(-1) },
    { icon: "→", label: "Turn right", action: () => props.turn(1) },
    { icon: "↑", label: "Increase tilt", action: () => props.tilt(1) },
    { icon: "↓", label: "Decrease tilt", action: () => props.tilt(-1) },
    { icon: "↺", label: "Reset view", action: props.reset },
  ];
  return (
    <div className="territory-buttons" role="group" aria-label={t("Map orientation")}>
      {buttons.map(({ icon, label, action }) => (
        <button type="button" key={label} onClick={action} aria-label={t(label)} title={t(label)}>
          {icon}
        </button>
      ))}
      {props.canFitAll && (
        <button className="territory-fit" type="button" onClick={props.fitAll}>
          {t("See all territories")}
        </button>
      )}
    </div>
  );
}

export function TerritoryLegend({
  areas,
  inventory,
  events,
  live = false,
  compact = false,
}: {
  readonly areas: boolean;
  readonly inventory: boolean;
  readonly events: boolean;
  readonly live?: boolean;
  readonly compact?: boolean;
}): ReactElement {
  const { t, language } = useLanguage();
  const states = areas
    ? [
        ["lower", "▼", "Fewer probes reporting in the area"],
        ["higher", "▲", "More area reports"],
        ["same", "■", "Area count unchanged"],
        ["unknown", "◇", "No observation or comparison"],
      ]
    : [
        [
          "reporting",
          "●",
          inventory ? "Listed as connected" : events ? "Connected in the interval" : "Reported",
        ],
        [
          "quiet",
          "●",
          inventory
            ? "Listed as disconnected"
            : events
              ? "Disconnected in the interval"
              : live
                ? "Reported disconnection"
                : "Stopped reporting",
        ],
        ["unknown", "●", live ? "No current reading" : "No observation"],
      ];
  return (
    <>
      <ul className="territory-legend small" aria-label={t("Map legend")}>
        {states.map(([tone, icon, key]) => (
          <li key={tone}>
            <b data-state={tone}>{icon}</b> {t(key!)}
          </li>
        ))}
      </ul>
      {!compact && (
        <details className="fold small">
          <summary>{t("How to read the map")}</summary>
          <p>
            {areas
              ? t("Lines show geographic proximity. Dotted lines join groups.")
              : language === "es"
                ? "En modo interconectado las líneas unen ubicaciones vecinas en una sola malla."
                : "Interconnected mode joins nearby locations in one mesh."}
          </p>
          <p>
            {areas
              ? t("Cells show their own observation time.")
              : language === "es"
                ? "El halo refleja las observaciones cercanas. Verde indica mayoría conectada y naranja o rojo, desconexiones. Sin observaciones, el fondo queda neutro."
                : "Halos show nearby observations. Green means mostly connected, orange or red means disconnections. Unobserved areas stay neutral."}
          </p>
        </details>
      )}
    </>
  );
}

export function TerritoryCoincidence({
  groups,
  previous,
  at,
}: {
  readonly groups: readonly (readonly number[])[];
  readonly previous: number;
  readonly at: number;
}): ReactElement | null {
  const { t } = useLanguage();
  if (groups.length === 0) return null;
  const counts = groups.map((group) => t("{count} probes", { count: group.length })).join(" · ");
  return (
    <p className="territory-coincident">
      {t("Nearby disconnections within {km} km · {from} → {to}", {
        km: COINCIDENCE_KM,
        from: utcStamp(previous),
        to: utcStamp(at),
      })}
      {" · "}
      {counts}
    </p>
  );
}
