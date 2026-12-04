import { lazy, Suspense, useMemo, type ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import type { CountryFeature } from "../../map/countries.js";
import { utcStamp } from "../../ui/time.js";
import { publicAirports } from "../../map/public-airports.js";
import type { LiveBundleState } from "../overview/useLiveBundle.js";
import { AtlasNavigationContext, useAtlasSession } from "./atlas-navigation.js";
import { useAtlasDirectory } from "./useAtlasDirectory.js";
import { stationOf } from "./territory-observations.js";
import { CountryPicker } from "./CountryPicker.js";
import { TerritoryViews } from "./TerritoryViews.js";
import "./territory.css";
import "./territory-navigation.css";

const WorldDeviceAtlas = lazy(() => import("./WorldDeviceAtlas.js"));

interface Props {
  readonly fixedZone?: string;
  readonly archiveOnly?: boolean;
  readonly initialMesh?: boolean;
  readonly evidence: LiveBundleState;
  readonly onReadingTime?: (at: number | null) => void;
}

export function TerritoryMap({
  fixedZone,
  archiveOnly = false,
  initialMesh = false,
  evidence,
  onReadingTime,
}: Props): ReactElement {
  const { t, language } = useLanguage();
  const { state } = useLive();
  const { shapes, index } = useAtlasDirectory(fixedZone, archiveOnly);
  const { country, worldSeed, navigation } = useAtlasSession(fixedZone);
  const bundle: ReplayBundle | null =
    evidence.status === "ready" &&
    (state === null || evidence.bundle.generatedAt === state.reading.generatedAt)
      ? evidence.bundle
      : null;
  const codes = [
    ...new Set([
      ...(index?.countries.map((entry) => entry.countryCode) ?? []),
      ...Object.keys(state?.zones ?? {}),
      ...(bundle?.zones ?? []),
    ]),
  ]
    .filter((zone) => /^[A-Z]{2}$/.test(zone))
    .sort((a, b) => zoneName(a, language).localeCompare(zoneName(b, language), language));
  const zone = country?.code;
  const counts = new Map(index?.countries.map((entry) => [entry.countryCode, entry.individuals]));
  const feature: CountryFeature | undefined = shapes?.features.find(
    (entry) => entry.properties.iso2 === zone,
  );
  const airports = useMemo(
    () =>
      publicAirports(state)
        .filter((site) => site.zone === zone)
        .map(stationOf),
    [state, zone],
  );
  return (
    <section className="card territory-map" aria-label={t("Node network")}>
      {fixedZone === undefined && codes.length > 0 && (
        <CountryPicker
          selected={zone ?? ""}
          options={[
            { code: "", name: t("World") },
            ...codes.map((code) => ({
              code,
              name: zoneName(code, language),
              ...(counts.has(code)
                ? { detail: t("{count} mapped devices", { count: counts.get(code)! }) }
                : {}),
            })),
          ]}
          onSelect={(code) => (code ? navigation.toCountry(code) : navigation.toWorld())}
        />
      )}
      {!archiveOnly && fixedZone && country && (
        <button className="territory-world" type="button" onClick={() => navigation.toWorld()}>
          {t("World")}
        </button>
      )}
      {zone ? (
        <AtlasNavigationContext.Provider
          value={
            fixedZone
              ? null
              : {
                  toWorld: navigation.toWorld,
                  toCountry: (code, seed) => {
                    if (codes.includes(code)) navigation.toCountry(code, seed);
                  },
                }
          }
        >
          <TerritoryViews
            key={zone}
            zone={zone}
            feature={feature}
            referenceStations={airports}
            bundle={bundle}
            showArchiveDate={archiveOnly}
            initialMesh={initialMesh}
            compact={Boolean(fixedZone) && !archiveOnly}
            entryCamera={fixedZone === undefined ? country?.seed : undefined}
            onReadingTime={onReadingTime ?? undefined}
          />
        </AtlasNavigationContext.Provider>
      ) : (
        <Suspense fallback={<p>{t("Loading the world atlas…")}</p>}>
          <WorldDeviceAtlas
            focusCountry={fixedZone}
            shapes={shapes}
            index={index}
            codes={fixedZone ? [fixedZone] : codes}
            entryCamera={worldSeed}
            onCountry={navigation.toCountry}
          />
        </Suspense>
      )}
      {!fixedZone && zone && bundle?.generatedAt && (
        <p className="small">
          {t("Area reading prepared: {time}", {
            time: utcStamp(Date.parse(bundle.generatedAt) / 1000),
          })}
        </p>
      )}
    </section>
  );
}
