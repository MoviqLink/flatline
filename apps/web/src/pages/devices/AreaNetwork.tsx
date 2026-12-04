import { useEffect, useMemo, useState, type ReactElement } from "react";
import type { BeaconCell } from "@flatline/catalog-types";
import { zoneName } from "../../copy/zone-name.js";
import { useBundle } from "../../data/BundleContext.js";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { fetchCountries, type CountryCollection } from "../../map/countries.js";
import { utcClock } from "../../ui/time.js";
import { AreaPlot } from "./AreaPlot.js";
import { areaFrames, change } from "./area-network.js";

export function AreaNetwork({ fixedZone }: { readonly fixedZone?: string }): ReactElement {
  const { bundle, selectedZone, setSelectedZone, selectedBin, setSelectedBin } = useBundle();
  const { t, language } = useLanguage();
  const fetchImpl = useFetch();
  const [shapes, setShapes] = useState<CountryCollection | null>(null);
  useEffect(() => {
    let active = true;
    fetchCountries(fetchImpl)
      .then((v) => {
        if (active) setShapes(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fetchImpl]);
  const zone =
    fixedZone ?? selectedZone ?? (bundle.zones.includes("FR") ? "FR" : (bundle.zones[0] ?? ""));
  const model = useMemo(() => areaFrames(bundle, zone), [bundle, zone]);
  const index = bundle.bins.indexOf(selectedBin);
  const now = model.frames[index] ?? null,
    before = model.frames[index - 1] ?? null;
  const rising = model.cells.filter(
    (c) => change(now?.get(c.cellId), before?.get(c.cellId)) === "higher",
  ).length;
  const falling = model.cells.filter(
    (c) => change(now?.get(c.cellId), before?.get(c.cellId)) === "lower",
  ).length;
  const label = (c: BeaconCell) =>
    t("Area {cell}: {previous} → {current} reporting", {
      cell: c.cellId,
      previous: before?.get(c.cellId) ?? "—",
      current: now?.get(c.cellId) ?? "—",
    });
  const comparison =
    now && before
      ? t("{fewer} areas with fewer probes reporting; {more} with more.", {
          fewer: falling,
          more: rising,
        })
      : t("Two comparable readings are needed to measure change.");
  return (
    <section className="card area-network" aria-label={t("Nearby probe areas")}>
      <h3>{t("Nearby probe areas")}</h3>
      <p>
        {t(
          "Follow changes in probe connections between readings. Power status needs separate electrical evidence.",
        )}
      </p>
      <div className="area-controls">
        {!fixedZone && (
          <label>
            {t("Country")}{" "}
            <select value={zone} onChange={(e) => setSelectedZone(e.target.value)}>
              {[...bundle.zones]
                .sort((a, b) =>
                  zoneName(a, language).localeCompare(zoneName(b, language), language),
                )
                .map((z) => (
                  <option key={z} value={z}>
                    {zoneName(z, language)}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          {t("Reading time")} <output>{utcClock(selectedBin)}</output>
          <input
            type="range"
            min={0}
            max={Math.max(0, bundle.bins.length - 1)}
            value={index}
            onChange={(e) => setSelectedBin(bundle.bins[Number(e.target.value)]!)}
          />
        </label>
      </div>
      {model.cells.length > 0 ? (
        <>
          <AreaPlot
            cells={model.cells}
            now={now}
            before={before}
            feature={shapes?.features.find((f) => f.properties.iso2 === zone)}
            summary={comparison}
            label={label}
          />
          <p className="small">{t("▼ Fewer reporting · ▲ More · ■ Unchanged · ◇ No comparison")}</p>
          <p aria-live="polite">{comparison}</p>
          <details className="fold">
            <summary>{t("Read the area counts")}</summary>
            <ul className="rows">
              {model.cells.map((c) => (
                <li key={c.cellId}>{label(c)}</li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p>
          {t(
            "No mapped group of five reporting probes was available for this country in the window.",
          )}
        </p>
      )}
      <p className="small">
        {t(
          "RIPE Atlas · Areas about 100 km across. Lines join nearby areas within 250 km and describe geographic proximity. Exact device positions and power lines are outside this map.",
        )}
      </p>
    </section>
  );
}
