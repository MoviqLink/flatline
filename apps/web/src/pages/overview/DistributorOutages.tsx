import type { ReactElement } from "react";
import {
  DISTRIBUTOR_REPORT_MAX_AGE_SECONDS,
  type DistributorReport,
} from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumber } from "../../i18n/translate.js";
import { useLive } from "../../live/LiveContext.js";
import { utcStamp } from "../../ui/time.js";

export function DistributorCredit({
  report,
}: {
  readonly report: DistributorReport;
}): ReactElement {
  const { t } = useLanguage();
  return (
    <p className="small">
      UK Power Networks, Live Faults,{" "}
      <a href={report.datasetUrl} rel="noreferrer noopener" style={{ overflowWrap: "anywhere" }}>
        {report.datasetUrl}
      </a>
      {" · CC BY 4.0"}
      {report.updatedAt === null
        ? ""
        : ` · ${t("Dataset updated: {time}", { time: utcStamp(report.updatedAt) })}`}
    </p>
  );
}

export function DistributorOutages(props: {
  readonly report: DistributorReport;
  readonly stale: boolean;
}): ReactElement {
  const { report } = props;
  const { t, language } = useLanguage();
  const { now } = useLive();
  const old =
    report.status === "stale" ||
    (report.updatedAt !== null &&
      (props.stale || now - report.updatedAt > DISTRIBUTOR_REPORT_MAX_AGE_SECONDS));
  return (
    <section className="card brief-block" aria-label={t("Distributor reports")}>
      <h3 className="label">{t("Distributor reports")}</h3>
      <p>{t("The reports cover parts of London, South East and East of England.")}</p>
      {old ? (
        <p>{t("The distributor’s last report is too old for a current count.")}</p>
      ) : report.openUnplanned === null ? (
        <p>{t("The distributor’s current report could not be read.")}</p>
      ) : (
        <p>
          <strong className="mono">{localNumber(language, report.openUnplanned.value)}</strong>{" "}
          {t(
            report.openUnplanned.value === 1
              ? "open unplanned fault reported"
              : "open unplanned faults reported",
          )}
        </p>
      )}
      <p className="small">
        {t("These records come from the distributor and are separate from Flatline’s estimate.")}
      </p>
      {report.updatedAt !== null && (
        <p className="small">
          {t("Dataset updated: {time}", { time: utcStamp(report.updatedAt) })}
        </p>
      )}
    </section>
  );
}
