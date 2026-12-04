import type { StateFile } from "@flatline/catalog-types";
import { FAMILY_DECLARATIONS } from "@flatline/adapters";
import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcClock } from "../../ui/time.js";
import { VERDICT } from "../overview/brief.js";
import type { LiveBundleState } from "../overview/useLiveBundle.js";
import "./evidence-path.css";

const sources: Readonly<Record<string, string>> = {
  atlas: "RIPE Atlas probes",
  ioda: "Internet signals (IODA)",
  "grid-operator": "Grid demand",
  "citizen-sensors": "Air sensors",
  radio: "Radio receivers",
};
export function EvidencePath({
  state,
  zone,
  evidence,
}: {
  readonly state: StateFile;
  readonly zone: string;
  readonly evidence: LiveBundleState;
}): ReactElement {
  const { t } = useLanguage();
  const entry = state.zones[zone]!;
  const result =
    evidence.status === "ready" && evidence.bundle.generatedAt === state.reading.generatedAt
      ? evidence.bundle.results[zone]?.[String(entry.bin)]
      : null;
  const groups = new Set(
    Object.entries(FAMILY_DECLARATIONS)
      .filter(([id, d]) => d.detects && result?.witnesses.used.some((family) => family === id))
      .map(([, d]) => d.block),
  );
  const route = result?.witnesses.routesStatus;
  const verdict =
    entry.level === "confirmed"
      ? {
          electrical: "Independent signals indicate an electricity disruption.",
          internet_disruption: "Independent signals indicate an internet disruption.",
          undetermined: "Disruption detected. Cause undetermined.",
        }[entry.kind?.value ?? "undetermined"]
      : VERDICT[entry.level];
  return (
    <section className="country-assessment" aria-label={t("How Flatline assessed this country")}>
      <h3>{t("How Flatline assessed this country")}</h3>
      <ol className="evidence-path">
        <li>
          <h3>{t("Signals used")}</h3>
          <p>
            {[...groups].map((group) => t(sources[group] ?? group)).join(" · ") ||
              t("No signal breakdown for this reading.")}
          </p>
        </li>
        <li>
          <h3>{t("Flatline compares them")}</h3>
          <p>
            {result
              ? t(groups.size === 1 ? "One independent group." : "{count} independent groups.", {
                  count: groups.size,
                })
              : t("No signal breakdown for this reading.")}
            {route === "intact" && <> {t("Internet routing above or at its usual threshold.")}</>}
            {route === "not_intact" && <> {t("Internet routing below its usual threshold.")}</>}
          </p>
        </li>
        <li>
          <h3>{t("Assessment")}</h3>
          <p className="brief-verdict">{t(verdict)}</p>
          <small>{utcClock(entry.bin)}</small>
        </li>
      </ol>
    </section>
  );
}
