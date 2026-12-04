import type { ReactElement } from "react";
import type { Fact } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useBundle } from "../data/BundleContext.js";
import { familyName } from "../copy/families.js";
import { Figure, FigureSourcesContext } from "../figure/Figure.js";
import { useFigureMode, type FigureMode } from "../shell/figure-mode.js";

function Part(props: {
  readonly fact: Fact;
  readonly label: string;
  readonly mode: FigureMode;
}): ReactElement {
  const { fact, label, mode } = props;
  return (
    <span className="family-counter-part" data-part={label}>
      <Figure
        value={fact.value}
        unit={fact.unit}
        unitLabel={label}
        sourceId={fact.sourceId}
        observedAt={fact.observedAt}
        retrievedAt={fact.retrievedAt}
        certainty={fact.certainty}
        mode={mode}
      />
    </span>
  );
}

/**
 * One counter per Family for the selected Bin, read from `bundle.familyCounts` and never from the
 * cells drawn on the map. A part with no Fact is left out, not shown as zero. A Family with
 * neither part is not drawn. The layer switches have no effect here.
 */
export function FamilyCounterBar(): ReactElement {
  const { t } = useLanguage();
  const { bundle, selectedBin } = useBundle();
  const mode = useFigureMode();
  const perFamily = bundle.familyCounts[String(selectedBin)] ?? {};
  const rows = Object.keys(perFamily)
    .sort()
    .flatMap((family) => {
      const counts = perFamily[family];
      if (counts === undefined) return [];
      const parts = [
        { label: "expected", fact: counts.expected },
        { label: "silent", fact: counts.silent },
      ].filter((p): p is { label: string; fact: Fact } => p.fact !== null && p.fact !== undefined);
      return parts.length === 0 ? [] : [{ family, parts }];
    });
  return (
    <FigureSourcesContext.Provider value="on-demand">
      <ul className="family-counter-bar" aria-label={t("Devices per witness family")}>
        {rows.map(({ family, parts }) => (
          <li key={family} className="family-counter" data-family={family}>
            <span className="family-counter-name">{t(familyName(family))}</span>{" "}
            {parts.map((p) => (
              <Part key={p.label} fact={p.fact} label={p.label} mode={mode} />
            ))}
          </li>
        ))}
      </ul>
    </FigureSourcesContext.Provider>
  );
}
