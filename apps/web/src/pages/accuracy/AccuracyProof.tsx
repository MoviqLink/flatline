import type { ReactElement } from "react";
import { zoneName } from "../../copy/zone-name.js";
import { catalogOrNull, useCatalog } from "../../data/CatalogContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { Translate } from "../../i18n/translate.js";
import { highestLevel, type EventRow } from "../../scoreboard/EventRows.js";
import { duration } from "./accuracy-time.js";

export { AccuracySummary } from "./AccuracySummary.js";

const EVIDENCE_LABELS = new Map([
  ["atlas", "Internet probes"],
  ["ioda", "Internet signals (IODA)"],
  ["grid-operator", "Grid operator data"],
  ["citizen-sensors", "Air sensors"],
  ["radio", "Radio receivers"],
]);

export function confirmedEvent(row: EventRow): boolean {
  const reported = row["confirmedDetected"];
  return typeof reported === "boolean" ? reported : highestLevel(row) === "confirmed";
}

function detectionTiming(delay: number, t: Translate): string {
  if (delay === 0) return t("Detected at the start of the outage");
  return t(
    delay < 0 ? "Detected {duration} before the outage" : "Detected {duration} after the outage",
    { duration: duration(delay, t) },
  );
}

export function AccuracyProof(props: {
  readonly events: readonly EventRow[];
}): ReactElement | null {
  const { t, language } = useLanguage();
  const catalog = catalogOrNull(useCatalog());
  const formatter = new Intl.ListFormat(language);
  const utcDate = new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  if (props.events.length === 0) return null;
  return (
    <section className="accuracy-proof" aria-labelledby="accuracy-confirmations">
      <h2 id="accuracy-confirmations">{t("Confirmed detections")}</h2>
      <p className="accuracy-sub">
        {t("Each time is measured against the event’s reference onset.")}
      </p>
      <ul className="accuracy-case-grid">
        {props.events.map((row) => {
          const record = catalog?.events.find((item) => item.id === row.event);
          const title = record ? t(record.name) : row.event;
          const places = row.zones.flatMap((item) =>
            typeof item["zone"] === "string" ? [zoneName(item["zone"], language)] : [],
          );
          const delay = row["delaySecondsToConfirmed"];
          const blocks = row["blocksAtFirstConfirmed"];
          const signals = Array.isArray(blocks)
            ? blocks.flatMap((id: unknown) => {
                const label = typeof id === "string" ? EVIDENCE_LABELS.get(id) : undefined;
                return label === undefined ? [] : [t(label)];
              })
            : [];
          const confirmedAt = row["kindAtUtc"];
          const timestamp = typeof confirmedAt === "string" ? Date.parse(confirmedAt) : NaN;
          return (
            <li className="accuracy-case" key={row.event} data-event={row.event}>
              <div>
                <h3>{title}</h3>
                {places.length > 1 && <p>{formatter.format(places)}</p>}
              </div>
              {typeof delay === "number" && Number.isFinite(delay) && (
                <div className="accuracy-delay" data-delay-seconds={delay}>
                  <strong>{detectionTiming(delay, t)}</strong>
                  {row["onsetUsed"] === "assumed" && <span>{t("Estimated reference time")}</span>}
                </div>
              )}
              {(Number.isFinite(timestamp) || signals.length > 0) && (
                <dl className="accuracy-evidence">
                  {Number.isFinite(timestamp) && (
                    <div>
                      <dt>{t("First confirmation")}</dt>
                      <dd>
                        <time dateTime={String(confirmedAt)}>{utcDate.format(timestamp)} UTC</time>
                      </dd>
                    </div>
                  )}
                  {signals.length > 0 && (
                    <div>
                      <dt>{t("Signals at confirmation")}</dt>
                      <dd>{signals.join(" · ")}</dd>
                    </div>
                  )}
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
