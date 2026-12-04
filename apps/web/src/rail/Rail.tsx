import { useMemo, useRef, type KeyboardEvent, type ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useBundle } from "../data/BundleContext.js";
import { buildRailSnapshot, orderRail, shapeMissing } from "./order.js";
import { useFigureMode } from "../shell/figure-mode.js";
import { RailRow } from "./RailRow.js";

export interface RailProps {
  /** Defaults to the mode of FigureModeProvider. */
  readonly mode?: "development" | "production";
  /** Codes that the country shapes file holds. When absent, no zone is marked as having no shape. */
  readonly countryCodes?: ReadonlySet<string> | readonly string[];
}

/** Zones by level, then probability. Reads BundleContext only, so it works when the map fails. */
export function Rail(props: RailProps): ReactElement {
  const { language, t } = useLanguage();
  const { bundle, selectedBin, selectedZone, setSelectedZone } = useBundle();
  const contextMode = useFigureMode();
  const listRef = useRef<HTMLUListElement>(null);
  const ordered = useMemo(
    () => orderRail(buildRailSnapshot(bundle, selectedBin, language)),
    [bundle, selectedBin, language],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>("[data-rail-button]") ?? [],
    );
    if (buttons.length === 0) return;
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    let next = at;
    if (event.key === "ArrowDown") next = Math.min(buttons.length - 1, at + 1);
    if (event.key === "ArrowUp") next = Math.max(0, at - 1);
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = buttons.length - 1;
    event.preventDefault();
    buttons[next]?.focus();
  };

  return (
    <nav aria-label={t("Zones")} className="rail">
      <ul
        ref={listRef}
        role="list"
        aria-label={t("Zones by level")}
        onKeyDown={onKeyDown}
        style={{ listStyle: "none", padding: 0 }}
      >
        {ordered.map((snapshot) => {
          const result = bundle.results[snapshot.zone]?.[String(selectedBin)];
          const shown = !snapshot.hatched && result !== undefined;
          return (
            <RailRow
              key={snapshot.zone}
              snapshot={snapshot}
              pOutage={shown ? result.pOutage : null}
              provisional={shown && result.provisional}
              recovering={shown && result.episode.recovering}
              noShape={
                props.countryCodes !== undefined && shapeMissing(snapshot.zone, props.countryCodes)
              }
              selected={selectedZone === snapshot.zone}
              bin={selectedBin}
              mode={props.mode ?? contextMode}
              onSelect={setSelectedZone}
            />
          );
        })}
      </ul>
    </nav>
  );
}
