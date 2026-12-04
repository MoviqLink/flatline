import type { ReactElement } from "react";
import type { ZoneResult } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { KindLabel } from "../copy/word-rule.js";
import { Figure, FigureSourcesContext, type FigureProps } from "../figure/Figure.js";
import { levelWord } from "../rail/order.js";
import { kindWording } from "./view-model.js";

/**
 * "<kind> <level>. Probability <p>. Dark share <v> (<low> to <high>). <n> independent blocks."
 * Probability is one Figure with no interval. Only the dark share carries an interval.
 */
export function HeadlineSentence(props: {
  readonly result: ZoneResult;
  readonly mode: FigureProps["mode"];
}): ReactElement {
  const { t } = useLanguage();
  const { result, mode } = props;
  const prov = result.provisional;
  const kind = kindWording(result);
  const level = levelWord(result.level);
  const interval = result.fusedDarkShareInterval;
  const blocks = result.supportingBlocks.length;
  return (
    <p data-panel="sentence">
      {kind === null ? null : (
        <>
          <KindLabel text={kind.text} />.{" "}
        </>
      )}
      {t(level)}. {t("Estimated chance of disruption")}{" "}
      <FigureSourcesContext.Provider value="value-only">
        <Figure {...result.pOutage} provisional={prov} mode={mode} />.{" "}
        {t("Devices estimated silent")}{" "}
        <Figure {...result.fusedDarkShare} provisional={prov} mode={mode} /> (
        {interval.lower === null ? (
          t("unbounded below")
        ) : (
          <Figure {...interval.lower} provisional={prov} mode={mode} />
        )}{" "}
        {t("to")} <Figure {...interval.upper} provisional={prov} mode={mode} />
        ).{" "}
      </FigureSourcesContext.Provider>
      <Figure
        value={blocks}
        unit="count"
        unitLabel={blocks === 1 ? "independent block" : "independent blocks"}
        sourceId={result.fusedDarkShare.sourceId}
        observedAt={result.fusedDarkShare.observedAt}
        retrievedAt={result.fusedDarkShare.retrievedAt}
        certainty="inferred"
        provisional={prov}
        mode={mode}
      />
    </p>
  );
}
