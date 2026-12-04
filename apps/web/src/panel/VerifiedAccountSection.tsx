import type { ReactElement } from "react";
import type { VerifiedAccount } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Quote } from "../copy/word-rule.js";
import { isoToEpoch, zoneLabel } from "../time/labels.js";

const VERDICT_WORDS: Readonly<Record<VerifiedAccount["verdict"], string>> = {
  match: "The verified onset matches the assumed onset",
  differs: "The verified onset differs from the assumed onset",
  "no-precise-source": "No precise source on record",
};

function when(iso: string, timeZone: string): string {
  const at = isoToEpoch(iso);
  return at === null ? iso : zoneLabel(at, timeZone);
}

/** A published account of the event, kept apart from the engine's reading. Label: reference. */
export function VerifiedAccountSection(props: {
  readonly account: VerifiedAccount;
  readonly timeZone: string;
}): ReactElement {
  const { t } = useLanguage();
  const { account, timeZone } = props;
  return (
    <section data-panel="verified-account" aria-labelledby="va-h">
      <h4 id="va-h">{t("Verified account")}</h4>
      <p data-account="verdict">
        {t(VERDICT_WORDS[account.verdict])} <span data-account="certainty">{t("reference")}</span>
      </p>
      <p data-account="assumed">
        {t("Assumed onset")} {when(account.assumedOnsetUtc, timeZone)}
      </p>
      {account.verifiedOnsetUtc !== null && (
        <p data-account="verified">
          {t("Verified onset")} {when(account.verifiedOnsetUtc, timeZone)}
        </p>
      )}
      {account.sourceGrade !== null && (
        <p data-account="grade">
          {t("Source grade:")} {t(account.sourceGrade)}
        </p>
      )}
      {account.quote !== null && (
        <p data-account="quote">
          {t("Quoted from the source:")} <Quote text={account.quote} />
        </p>
      )}
    </section>
  );
}
