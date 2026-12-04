import type { ReactElement } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import type { GenerationMix as Mix } from "@flatline/catalog-types";
import { useLive } from "../../live/LiveContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { formatCount } from "../../figure/format.js";
import { StackedBar } from "../../ui/StackedBar.js";
import { FactFooter } from "../../ui/FactFooter.js";
import { commonOrigin, fuelColor, rowsOf, partText, plainName } from "./mix-rows.js";
import { ElectricityTime } from "./ElectricityTime.js";
import "./generation-mix.css";

export function GenerationMix({
  mix,
}: {
  readonly mix: Mix | null | undefined;
}): ReactElement | null {
  const { language, t } = useLanguage();
  const { now } = useLive();
  if (mix === undefined) return null;
  if (mix === null)
    return (
      <section className="card flow-card mix" data-mix="none">
        <h3>{t("Generation")}</h3>
        <p>{t("No generation was published for this check.")}</p>
      </section>
    );
  const limit = WITNESS_REGISTRY.find((e) => e.id === mix.total.sourceId[0])?.maxAgeSeconds;
  const age = Math.max(now, mix.total.retrievedAt) - mix.total.observedAt;
  const late = limit !== undefined && age > limit;
  const rows = rowsOf(mix);
  const sameOrigin = commonOrigin(mix.sources);
  const fuelName = (name: string): string =>
    t(/^\d+ smaller sources$/.test(name) ? "Other sources" : name);
  return (
    <section className="card flow-card mix" data-mix="listed" data-late={late}>
      <h3>{t("Generation")}</h3>
      <p className="flow-power-amount mono">
        {localNumeral(language, formatCount(mix.total.value))} MW
      </p>
      <p className="small flow-power-time" data-mix="time">
        <ElectricityTime fact={mix.total} />
      </p>
      {rows.length > 0 && (
        <StackedBar
          label={t("Generation by source")}
          parts={rows.map((r) => ({
            name: fuelName(r.name),
            share: r.share,
            color: fuelColor(r.name),
            value: partText(r.share),
          }))}
        />
      )}
      <details className="fold flow-detail flow-power-provenance">
        <summary>{t("Source and validity")}</summary>
        <FactFooter fact={mix.total} label={t("Generation total")} />
        {mix.sources.length > 0 && (
          <dl className="power-source-grid" data-mix="values">
            {mix.sources.map(({ name, power }) => (
              <div key={name} style={{ borderBlockStartColor: `var(${fuelColor(name)})` }}>
                <dt>{t(plainName(name))}</dt>
                <dd>
                  <div className="generation-source-values">
                    <span className="mono">
                      {localNumeral(language, formatCount(power.value))} MW
                    </span>
                    {power.value > 0 && mix.total.value > 0 && (
                      <span className="generation-source-share">
                        {partText(power.value / mix.total.value)}
                      </span>
                    )}
                  </div>
                  {power.value < 0 && <small>{t("Power drawn from the grid")}</small>}
                  {sameOrigin === undefined && <FactFooter fact={power} />}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {sameOrigin !== undefined ? (
          <FactFooter fact={sameOrigin} label={t("Published megawatts")} />
        ) : null}
      </details>
    </section>
  );
}
