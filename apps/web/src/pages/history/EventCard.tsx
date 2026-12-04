import type { ReactElement } from "react";
import type { CatalogEntry } from "@flatline/catalog-types";
import { Words } from "../../copy/word-rule.js";
import { zoneName } from "../../copy/zone-name.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { Link } from "../../router/Router.js";
import { isoToEpoch, utcLabel } from "../../time/labels.js";
import { Bar } from "../../ui/Bar.js";
import { LevelChip } from "../../ui/Chip.js";
import { formatPercent } from "../../ui/format.js";
import "./catalogue-card.css";

export function EventCard({
  entry,
  peak,
}: {
  readonly entry: CatalogEntry;
  readonly peak: number | null;
}): ReactElement {
  const { t, language } = useLanguage();
  const name = t(entry.name);
  const titleAndDate = /^(.*), (\d{1,2} .+ \d{4})$/.exec(name);
  const onset = entry.verifiedOnsetUtc ?? entry.assumedOnsetUtc;
  const epoch = isoToEpoch(onset);
  const date =
    epoch === null
      ? titleAndDate?.[2]
      : new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" }).format(
          epoch * 1000,
        );
  const places = entry.zones.map((zone) => zoneName(zone, language)).join(" · ");

  return (
    <Link href={"/history/" + encodeURIComponent(entry.id)} className="card event-card">
      <LevelChip level="confirmed" />
      <div className="event-heading">
        <h2>
          <Words text={titleAndDate?.[1] ?? name} literal />
        </h2>
        <p className="event-date">
          {date && <span>{date}</span>}
          {epoch !== null && (
            <time
              dateTime={onset}
              title={t(entry.verifiedOnsetUtc ? "Verified onset" : "Assumed onset")}
            >
              {utcLabel(epoch)}
            </time>
          )}
        </p>
        {entry.zones.length > 1 && <p className="event-places">{places}</p>}
      </div>
      {peak !== null && (
        <div className="event-peak">
          <strong>{formatPercent(peak)}</strong>
          <span>{t("Devices without signal at peak")}</span>
          <div aria-hidden="true">
            <Bar share={peak} label="Peak dark share" alert />
          </div>
        </div>
      )}
      <span className="event-action">
        <Words text="Replay blackout" /> <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
