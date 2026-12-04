import { useMemo, type ReactElement } from "react";
import { BIN_SECONDS } from "@flatline/engine";
import { zoneName } from "../copy/zone-name.js";
import { useBundle } from "../data/BundleContext.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { isHatched } from "../rail/order.js";
import { utcLabel, zoneLabel } from "../time/labels.js";
import { replayMoments, type ReplayMoment } from "./replay-moments.js";

const NAMES: Readonly<Record<ReplayMoment["kind"], string>> = {
  onset: "Reported start",
  assumed: "Approximate start used by Flatline",
  simulation: "Scenario starts",
  watch: "Flatline flags unusual signals",
  confirmed: "Flatline confirms an incident",
  recovering: "Flatline sees signs of recovery",
  cleared: "Flatline clears its alert",
  restoration: "Reported restoration",
};

function Moment({ moment }: { readonly moment: ReplayMoment }): ReactElement {
  const { bundle, selectedBin, selectedZone, setSelectedBin } = useBundle();
  const { t, language } = useLanguage();
  const { epoch, kind, bin, restoration, zones } = moment;
  const localZone =
    selectedZone === null
      ? bundle.timeZone
      : (bundle.zoneTimeZones[selectedZone] ?? bundle.timeZone);
  const from = zoneLabel(epoch, localZone);
  const time =
    zones === undefined
      ? from
      : `${utcLabel(epoch).slice(0, 5)}–${zoneLabel(epoch + BIN_SECONDS, localZone)}`;
  const label = restoration?.what[language === "es" ? 1 : 0] ?? t(NAMES[kind]);
  const date = new Date(epoch * 1000).toISOString();
  const sameDate =
    date.slice(0, 10) === new Date((bundle.bins[0] ?? epoch) * 1000).toISOString().slice(0, 10);
  const source =
    kind === "onset" && bundle.verifiedAccount.sourceGrade === "press"
      ? t("Published reporting")
      : zones === undefined
        ? null
        : t("Flatline estimate from signals in this interval");
  const at = (
    <time className="mono" dateTime={date}>
      {sameDate ? "" : `${date.slice(0, 10)} · `}
      {time}
    </time>
  );
  return (
    <li data-moment={kind} data-active={bin === selectedBin}>
      {bin === null ? (
        <div>
          {at}
          <strong>{label}</strong>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setSelectedBin(bin)}
          aria-current={bin === selectedBin ? "step" : undefined}
        >
          {at}
          <strong>{label}</strong>
        </button>
      )}
      <p className="replay-provenance">
        {zones?.map((zone) => zoneName(zone, language)).join(", ")}
        {zones !== undefined && source !== null && " · "}
        {source}
        {bin === null && <> · {t("Outside the recorded samples")}</>}
      </p>
    </li>
  );
}

export function ReplayTimeline(): ReactElement {
  const { bundle, selectedBin, selectedZone } = useBundle();
  const { t } = useLanguage();
  const moments = useMemo(() => replayMoments(bundle, selectedZone), [bundle, selectedZone]);
  const current = bundle.zones
    .map((zone) => bundle.results[zone]?.[String(selectedBin)])
    .filter((r) => !isHatched(r));
  const watch = current.filter((r) => r?.level === "watch").length;
  const confirmed = current.filter((r) => r?.level === "confirmed").length;
  const title = t("Event timeline");
  return (
    <section className="replay-card replay-timeline" aria-label={title}>
      <header className="replay-card-heading">
        <h2>{title}</h2>
      </header>
      <p>
        {t("Flatline’s estimate now · {watch} on watch · {confirmed} confirmed", {
          watch,
          confirmed,
        })}
      </p>
      <ol className="replay-moments">
        {moments.map((moment) => (
          <Moment key={`${moment.kind}-${moment.epoch}`} moment={moment} />
        ))}
      </ol>
      {!moments.some((m) => m.kind === "confirmed") && (
        <p>{t("Flatline did not confirm an incident in these samples.")}</p>
      )}
      {!moments.some(
        (m) => m.kind === "restoration" || m.kind === "recovering" || m.kind === "cleared",
      ) && <p>{t("The available readings give no recovery time.")}</p>}
    </section>
  );
}
