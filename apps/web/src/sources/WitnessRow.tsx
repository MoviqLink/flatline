import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { TERMS_NOT_ON_RECORD } from "../copy/copy.js";
import { shownCredit } from "../copy/credit.js";
import type { SourceInfo, WitnessEntryView } from "./types.js";

export const RECORDED_HERE = "Stored here";
export const NOT_STORED_HERE = "Not stored here";

const SIGNALS: Readonly<Record<string, string>> = {
  ioda: "Tracks internet reachability. Active probes check for replies and routing monitors check which network routes are still announced.",
  ripestat:
    "Counts the network blocks visible in BGP route collectors by country. Routes may remain visible after local equipment stops replying.",
};

/** True when the row must show the fallback and the entry id must be logged. */
export function lacksTerms(entry: WitnessEntryView, info: SourceInfo | undefined): boolean {
  return !entry.creditLine || !info?.terms;
}

function safeHref(url: string): string | null {
  return /^https:\/\//.test(url) ? url : null;
}

export function WitnessRow({
  entry,
  info,
  observedAt,
}: {
  entry: WitnessEntryView;
  info: SourceInfo | undefined;
  observedAt?: number | undefined;
}): ReactElement {
  const { t } = useLanguage();
  const href = info?.ownerUrl ? safeHref(info.ownerUrl) : null;
  const signal = SIGNALS[entry.id];
  return (
    <li id={entry.id} data-witness={entry.id} className="card credit-source">
      <header>
        <h3>{info?.name || entry.id}</h3>
        <p data-field="storage" className="credit-note">
          {t(entry.storable ? RECORDED_HERE : NOT_STORED_HERE)}
        </p>
      </header>
      <p data-field="credit">
        {entry.creditLine ? shownCredit(entry.creditLine, observedAt) : t(TERMS_NOT_ON_RECORD)}
      </p>
      {signal && <p className="credit-note">{t(signal)}</p>}
      {href && (
        <p>
          <a href={href} rel="noreferrer noopener">
            {t("Source website")}
          </a>
        </p>
      )}
      <details className="credit-source__terms">
        <summary>{t("Terms of use")}</summary>
        <p data-field="terms">{t(info?.terms || TERMS_NOT_ON_RECORD)}</p>
      </details>
    </li>
  );
}
