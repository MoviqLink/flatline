import type { ReactElement } from "react";
import { FAMILY_DECLARATIONS } from "@flatline/adapters";
import type { ReplayBundle, StateFile } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcClock } from "../../ui/time.js";
import type { LiveBundleState } from "./useLiveBundle.js";

/** Only cells unambiguously assigned to the zone and the same observation time are comparable. */
export function coverageAt(bundle: ReplayBundle, zone: string, bin: number) {
  const cells = bundle.beaconCells[String(bin)];
  const result = bundle.results[zone]?.[String(bin)];
  if (!cells || !result) return null;
  const local = cells.filter(
    (c) => c.zone === zone && c.family === "ripe-atlas-probes" && c.cellSizeKm >= 100,
  );
  const used = new Set(result.witnesses.used);
  const blocks = new Set(
    Object.entries(FAMILY_DECLARATIONS)
      .filter(([id, d]) => d.detects && used.has(id))
      .map(([, d]) => d.block),
  );
  return {
    mapped: local.length,
    covered: local.filter((c) => c.count >= 5).length,
    blocks: blocks.size,
  };
}

export function SpatialCoverage({
  state,
  zone,
  evidence,
}: {
  readonly state: StateFile;
  readonly zone: string;
  readonly evidence: LiveBundleState;
}): ReactElement {
  const { t } = useLanguage();
  const bin = Number(state.zones[zone]?.bin);
  const snapshot =
    evidence.status === "ready" && evidence.bundle.generatedAt === state.reading.generatedAt
      ? coverageAt(evidence.bundle, zone, bin)
      : null;
  return (
    <section aria-label={t("Local detection coverage")} className="coverage-detail">
      <h4>{t("Could Flatline see a local disruption?")}</h4>
      {snapshot ? (
        <>
          <p>
            {snapshot.mapped > 0
              ? t(
                  "{covered} of {mapped} mapped areas had at least five reporting internet probes.",
                  { covered: snapshot.covered, mapped: snapshot.mapped },
                )
              : t("No probe areas could be assigned to this country at this time.")}
          </p>
          <p>
            {t(
              "Independent detection groups available: {count}. A country-wide count can hide local gaps.",
              { count: snapshot.blocks },
            )}
          </p>
          <p className="small">
            {t(
              "Calculated from RIPE Atlas areas and the witnesses used at {time}. Areas are about 100 km across. Border cells shared by countries are excluded.",
              { time: utcClock(bin) },
            )}
          </p>
        </>
      ) : (
        <p>
          {evidence.status === "loading" || evidence.status === "idle"
            ? t("Loading the coverage for this reading.")
            : t("Matching area and witness counts are unavailable for this reading.")}
        </p>
      )}
    </section>
  );
}
