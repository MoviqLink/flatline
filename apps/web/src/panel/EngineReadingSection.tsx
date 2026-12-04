import type { ReactElement } from "react";
import type { ZoneResult } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { KindLabel } from "../copy/word-rule.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { levelWord } from "../rail/order.js";
import { kindWording } from "./view-model.js";

export const NO_FIGURES = "No figures here: no witness is used at this time.";

/** What the engine inferred. Never merged with the verified account. */
export function EngineReadingSection(props: {
  readonly result: ZoneResult | undefined;
  readonly mode: FigureProps["mode"];
}): ReactElement {
  const { t } = useLanguage();
  const { result, mode } = props;
  if (result === undefined) {
    return (
      <section data-panel="engine-reading" aria-labelledby="er-h">
        <h4 id="er-h">{t("Engine reading")}</h4>
        <p>{t("No data")}</p>
      </section>
    );
  }
  const kind = kindWording(result);
  const prov = result.provisional;
  return (
    <section data-panel="engine-reading" aria-labelledby="er-h">
      <h4 id="er-h">{t("Engine reading")}</h4>
      <p>
        {t("Level:")} {t(levelWord(result.level))}. {t("Kind:")}{" "}
        {kind === null ? t("none assigned") : <KindLabel text={kind.text} />}. {t("Alert:")}{" "}
        {t(result.alert ? "raised" : "not raised")}.
      </p>
      {result.witnesses.used.length === 0 ? (
        <p data-panel="no-figures">{t(NO_FIGURES)}</p>
      ) : (
        <>
          <p>
            {t("Probability")} <Figure {...result.pOutage} provisional={prov} mode={mode} />
          </p>
          <p>
            {t("Dark share")}{" "}
            <Figure
              {...result.fusedDarkShare}
              unitLabel="share of witnesses dark"
              provisional={prov}
              mode={mode}
            />
          </p>
        </>
      )}
    </section>
  );
}
