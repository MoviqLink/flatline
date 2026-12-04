import { useMemo, useState, type ReactElement } from "react";
import { percentReading } from "../copy/readings.js";
import { familyName } from "../copy/families.js";
import { useBundle } from "../data/BundleContext.js";
import { localNumber } from "../i18n/translate.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { utcLabel } from "../time/labels.js";
import { ShareRing } from "../ui/ShareRing.js";
import { deviceHistory } from "./device-history.js";
import { ReplayPlot } from "./ReplayPlot.js";

export function ReplayDevices(): ReactElement {
  const { bundle, selectedBin } = useBundle();
  const { language, t } = useLanguage();
  const history = useMemo(() => deviceHistory(bundle), [bundle]);
  const [picked, setPicked] = useState("");
  const row = history.find(({ family }) => family === picked) ?? history[0];
  const now = row?.samples.get(selectedBin);
  const format = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  const number = (value: number): string =>
    language === "en" ? format.format(value) : localNumber(language, Math.round(value));
  const label = t("Devices in contact");
  return (
    <section className="replay-card replay-devices" aria-label={label}>
      <header className="replay-card-heading">
        <h2>{label}</h2>
        {row !== undefined && history.length > 1 && (
          <select
            aria-label={t("Device family")}
            value={row.family}
            onChange={(e) => setPicked(e.target.value)}
          >
            {history.map(({ family }) => (
              <option value={family} key={family}>
                {t(familyName(family))}
              </option>
            ))}
          </select>
        )}
      </header>
      {row === undefined ? (
        <p>{t("This replay has no device counts.")}</p>
      ) : (
        <>
          <div className="replay-device-reading">
            {now === undefined ? (
              <p>{t("No count for this interval.")}</p>
            ) : (
              <>
                <ShareRing
                  share={now.connected / now.counted.value}
                  value={percentReading(now.connected / now.counted.value)}
                />
                <div>
                  <strong className="replay-reading-number">{number(now.connected)}</strong>
                  <p>
                    {t("of {expected} expected · {silent} silent", {
                      expected: number(now.counted.value),
                      silent: number(now.silent),
                    })}
                  </p>
                </div>
              </>
            )}
          </div>
          <ReplayPlot
            bins={bundle.bins}
            bin={selectedBin}
            points={row.points}
            unit={t("devices")}
            label={t("{family} still in contact over time", { family: t(familyName(row.family)) })}
          />
          <p className="replay-provenance">
            {t("All replay zones · Expected minus silent devices")}
            {now !== undefined && <> · {utcLabel(Number(now.counted.observedAt))}</>}
            <br />
            {bundle.kind === "simulation" ? t("Simulated counts") : t("Counted device signals")}
          </p>
        </>
      )}
    </section>
  );
}
