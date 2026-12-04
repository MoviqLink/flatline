import { useEffect, useState, type ReactElement } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { fetchCountries, type CountryFeature } from "../../map/countries.js";
import { Link } from "../../router/Router.js";
import { utcStamp } from "../../ui/time.js";
import { DeviceViewport } from "./DeviceViewport.js";
import { TerritoryLegend } from "./TerritoryControls.js";
import { monitorPresence } from "./monitor-reading.js";
import { EMPTY_AREAS } from "./territory-area.js";
import { useTerritoryNavigation } from "./territory-navigation.js";
import { useMonitorReading } from "./useMonitorReading.js";
import "./territory.css";

const clock = () => Date.now() / 1000;
const noDrops = new Set<number>();

export function LiveTerritoryMap({
  zone,
  onReadingTime,
}: {
  readonly zone: string;
  readonly onReadingTime: (at: number | null) => void;
}): ReactElement {
  const { t } = useLanguage();
  const fetchImpl = useFetch();
  const navigation = useTerritoryNavigation();
  const [feature, setFeature] = useState<CountryFeature>();
  const [selectedNode, selectNode] = useState<string | null>(null);
  const [now, setNow] = useState(clock);
  const { status, reading } = useMonitorReading(zone);

  useEffect(() => {
    let active = true;
    void fetchCountries(fetchImpl).then(
      ({ features }) =>
        active && setFeature(features.find((entry) => entry.properties.iso2 === zone)),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [fetchImpl, zone]);

  useEffect(() => setNow(clock()), [reading]);
  useEffect(() => {
    if (reading?.mode !== "live") return;
    let nextExpiry = Infinity;
    for (const node of reading.nodes)
      if (node.status !== "unknown" && node.validUntil > now)
        nextExpiry = Math.min(nextExpiry, node.validUntil);
    if (Number.isFinite(nextExpiry)) {
      const timer = window.setTimeout(
        () => setNow(clock()),
        Math.min(2147483000, Math.max(0, Math.ceil((nextExpiry - clock()) * 1000)) + 5),
      );
      return () => clearTimeout(timer);
    }
  }, [reading, now]);

  const nodes = reading?.nodes ?? [];
  const statuses = monitorPresence(reading, now);
  const selectedAt = nodes.find((node) => node.id === selectedNode)?.lastObservedAt ?? null;
  useEffect(() => onReadingTime(selectedAt), [onReadingTime, selectedAt]);

  const label =
    status === "loading"
      ? "Loading live node readings…"
      : status === "unavailable"
        ? "Local monitor unavailable."
        : reading?.mode === "live"
          ? "Live monitor"
          : reading?.mode === "replay"
            ? "Historical replay"
            : "Monitor paused";
  return (
    <section
      className="card territory-map"
      aria-label={t("Node network")}
      data-monitor-status={status}
    >
      <Link href="/devices" className="territory-world">
        {t("World")}
      </Link>
      <p className="small" role="status">
        <strong>{t(label)}</strong>
        {reading?.generatedAt && (
          <>
            {" · "}
            <time dateTime={new Date(reading.generatedAt * 1000).toISOString()}>
              {t("Last monitor check: {time}", { time: utcStamp(reading.generatedAt) })}
            </time>
          </>
        )}
      </p>
      {(feature || nodes.length > 0) && (
        <DeviceViewport
          zone={zone}
          feature={feature}
          nodes={nodes}
          areas={EMPTY_AREAS}
          statuses={statuses}
          dropping={noDrops}
          selectedNode={selectedNode}
          navigation={navigation}
          onSelect={selectNode}
          at={selectedAt}
          until={null}
          showAreas={false}
          canFitAll={false}
          liveReading
        />
      )}
      {reading && <TerritoryLegend areas={false} inventory={false} events={false} live compact />}
    </section>
  );
}
