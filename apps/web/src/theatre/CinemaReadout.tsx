import { useMemo, type ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { zoneName } from "../copy/zone-name.js";
import { useBundle } from "../data/BundleContext.js";
import { buildRailSnapshot, levelWord, orderRail } from "../rail/order.js";

/**
 * The selected zone’s level in cinema mode. Hidden by CSS outside that mode.
 */
export function CinemaReadout(): ReactElement {
  const { language, t } = useLanguage();
  const { bundle, selectedBin, selectedZone } = useBundle();
  const zone = useMemo(
    () => selectedZone ?? orderRail(buildRailSnapshot(bundle, selectedBin))[0]?.zone ?? null,
    [selectedZone, bundle, selectedBin],
  );
  const result = zone === null ? undefined : bundle.results[zone]?.[String(selectedBin)];
  return (
    <div className="cinema-readout" data-theatre="cinema-readout">
      {zone !== null && (
        <p className="cinema-level">
          {language === "en" ? zone : zoneName(zone, language)}:{" "}
          {t(result === undefined ? "No data" : levelWord(result.level))}
        </p>
      )}
    </div>
  );
}
