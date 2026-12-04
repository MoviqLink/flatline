import type { ReactElement } from "react";
import { useBundle } from "../data/BundleContext.js";
import { useLanguage } from "../i18n/LanguageContext.js";

export function ReplayHeatKey(): ReactElement {
  const { bundle, selectedBin } = useBundle();
  const { t } = useLanguage();
  const cells = bundle.beaconCells[String(selectedBin)] ?? [];
  const probes =
    bundle.familyCounts[String(selectedBin)]?.["ripe-atlas-probes"]?.expected?.value ?? 0;
  const available = probes > 0 && cells.some((cell) => cell.family === "ripe-atlas-probes");
  return (
    <div className="replay-heat-key" data-heat={available ? "shown" : "missing"}>
      <strong>{t("Probe connectivity map")}</strong>
      {available ? (
        <>
          <ul aria-label={t("Probe connectivity legend")}>
            <li data-heat-tone="warm">{t("More probes in contact")}</li>
            <li data-heat-tone="cool">{t("Fewer probes in contact")}</li>
          </ul>
          <p>{t("Each cell is compared with its own peak during this replay.")}</p>
          <p>{t("Country outlines show Flatline’s estimate. Cells show internet connectivity.")}</p>
          <small>
            {bundle.kind === "simulation" ? t("Simulated counts") : t("Counted device signals")}
          </small>
        </>
      ) : (
        <p>{t("No probe cells for this interval.")}</p>
      )}
    </div>
  );
}
