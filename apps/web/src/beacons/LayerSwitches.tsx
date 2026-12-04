import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useBundle } from "../data/BundleContext.js";
import { familyName } from "../copy/families.js";
import { bundleFamilies, useBeaconLayers } from "./layers.js";

/**
 * One switch per Family. Pressing it changes only the visibility of that Family's beacon layer and
 * keeps the shared `beaconLayersOn` flag equal to "any layer is on". It never touches a counter.
 */
export function LayerSwitches(): ReactElement | null {
  const { t } = useLanguage();
  const { bundle, setBeaconLayer } = useBundle();
  const { visible, setVisible } = useBeaconLayers();
  const families = bundleFamilies(bundle);
  if (families.length === 0) return null;
  const toggle = (family: string): void => {
    const on = visible[family] !== true;
    setVisible(family, on);
    setBeaconLayer(on || families.some((f) => f !== family && visible[f] === true));
  };
  return (
    <div className="layer-switches" role="group" aria-label={t("Beacon layers")}>
      {families.map((family) => {
        const on = visible[family] === true;
        return (
          <button
            key={family}
            type="button"
            role="switch"
            aria-checked={on}
            className="chip layer-switch"
            onClick={() => toggle(family)}
          >
            {t(familyName(family))}: {t(on ? "shown" : "hidden")}
          </button>
        );
      })}
    </div>
  );
}
