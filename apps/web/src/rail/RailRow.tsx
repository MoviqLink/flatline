import type { ReactElement } from "react";
import type { Fact } from "@flatline/catalog-types";
import { Figure, FigureSourcesContext } from "../figure/Figure.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { zoneName } from "../copy/zone-name.js";
import { NOT_DRAWN_NO_SHAPE as NO_SHAPE } from "../copy/copy.js";
import { MiniTrace } from "./MiniTrace.js";
import type { RailSnapshot } from "./order.js";

export interface RailRowProps {
  readonly snapshot: RailSnapshot;
  /** The probability Fact of the selected bin. Absent for a hatched zone. */
  readonly pOutage: Fact | null;
  readonly provisional: boolean;
  readonly recovering: boolean;
  readonly noShape: boolean;
  readonly selected: boolean;
  readonly bin: number;
  readonly mode: "development" | "production";
  readonly onSelect: (zone: string) => void;
}

const SIX_HOURS = 6 * 3600;

export function RailRow(props: RailRowProps): ReactElement {
  const { language, t } = useLanguage();
  const { snapshot: s } = props;
  return (
    <li className="rail-row" data-zone={s.zone} data-hatched={s.hatched}>
      <button
        type="button"
        className="rail-button"
        data-rail-button=""
        aria-pressed={props.selected}
        style={{ minHeight: 44, width: "100%", textAlign: "left" }}
        onClick={() => props.onSelect(s.zone)}
      >
        <span className="rail-name">{zoneName(s.zone, language)}</span>{" "}
        <span className="rail-word" data-level={s.level ?? "hatched"}>
          {t(s.word)}
        </span>
        {s.hatched ? null : (
          <>
            {props.provisional ? <span className="rail-tag"> {t("Provisional")}</span> : null}
            {props.recovering ? <span className="rail-tag"> {t("Recovering")}</span> : null}
            {props.pOutage === null ? null : (
              <>
                {" "}
                <FigureSourcesContext.Provider value="value-only">
                  <Figure {...props.pOutage} mode={props.mode} provisional={props.provisional} />
                </FigureSourcesContext.Provider>{" "}
                {t("estimated chance of disruption")}
              </>
            )}
            <MiniTrace
              points={s.trace.points}
              from={props.bin - SIX_HOURS}
              to={props.bin}
              summary={s.trace.summary}
            />
            <span className="rail-summary">{s.trace.summary}</span>
          </>
        )}
        {props.noShape ? <span className="rail-noshape"> {t(NO_SHAPE)}</span> : null}
      </button>
    </li>
  );
}
