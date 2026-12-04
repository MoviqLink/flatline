import type { StateFile } from "@flatline/catalog-types";
import type { ReactElement } from "react";
import { supplementarySource } from "../../copy/supplementary-devices.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { FactFooter } from "../../ui/FactFooter.js";
import { utcStamp } from "../../ui/time.js";

export function SupplementaryDevices({
  state,
}: {
  readonly state: StateFile;
}): ReactElement | null {
  const { t } = useLanguage();
  const sources = Object.entries(supplementarySource).filter(
    ([id]) => state.sources[id] !== undefined,
  );
  if (sources.length === 0) return null;
  return (
    <section>
      <h2>{t("Other device networks")}</h2>
      <ul className="rows">
        {sources.map(([id, source]) => {
          const status = state.sources[id];
          const family = state.devices[id];
          return (
            <li key={id}>
              <strong>{t(source.label)}</strong>
              <p>
                {status?.answered === true
                  ? t(family?.note ?? "")
                  : t("The source did not return a recent observation.")}
              </p>
              {family?.worldwide != null && <FactFooter fact={family.worldwide.reported} />}
              {status?.answered !== true && status?.lastObservationAt != null && (
                <p className="small">
                  {t("Last observation {time}", { time: utcStamp(status.lastObservationAt) })}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
