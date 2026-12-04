import type { ReactElement } from "react";
import { SIMULATION_LABEL } from "../copy/copy.js";
import { PAGE_TEXT } from "../copy/pages.js";
import { Words } from "../copy/word-rule.js";
import { zoneName } from "../copy/zone-name.js";
import { useBundle } from "../data/BundleContext.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { hatchedText, isHatched } from "../rail/order.js";
import { isWarmingUp } from "../timebar/replay-start.js";

export function ReplayOverlay(): ReactElement {
  const { bundle, selectedBin, selectedZone } = useBundle();
  const { language, t } = useLanguage();
  const zone = selectedZone ?? bundle.zones[0];
  const result = zone === undefined ? undefined : bundle.results[zone]?.[String(selectedBin)];
  const valid = result !== undefined && !isHatched(result);
  const word = valid
    ? { none: "Normal signal level", watch: "On watch", confirmed: "Confirmed" }[result.level]
    : hatchedText(result?.note, zone !== undefined && isWarmingUp(bundle, zone, selectedBin));
  const cadence = ((bundle.bins[1] ?? selectedBin) - (bundle.bins[0] ?? selectedBin)) / 60;
  return (
    <div className="replay-overlay" data-theatre="overlay">
      <div>
        <h1 className="replay-title">
          <Words text={bundle.name} />
        </h1>
        <p className="small">
          <span data-opening>
            {bundle.kind === "simulation" ? t(SIMULATION_LABEL) : t(PAGE_TEXT.replay.opening)}
          </span>
          {cadence > 0 && <> · {t("One step every {minutes} min", { minutes: cadence })}</>}
        </p>
      </div>
      {zone !== undefined && (
        <div className="replay-level" data-level={valid ? result.level : "no_reading"}>
          <span>{zoneName(zone, language)}</span>
          <strong>{t(word)}</strong>
        </div>
      )}
    </div>
  );
}
