import type { ReactElement } from "react";
import { TERMS_NOT_ON_RECORD } from "../copy/copy.js";
import { shownCredit } from "../copy/credit.js";
import type { SourceInfo, WitnessEntryView } from "./types.js";

export const RECORDED_HERE = "Stored here";
export const NOT_STORED_HERE = "Not stored here";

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
}: {
  entry: WitnessEntryView;
  info: SourceInfo | undefined;
}): ReactElement {
  const href = info?.ownerUrl ? safeHref(info.ownerUrl) : null;
  return (
    <li data-witness={entry.id} className="card">
      <h3>{info?.name || entry.id}</h3>
      <p data-field="credit">
        {entry.creditLine ? shownCredit(entry.creditLine) : TERMS_NOT_ON_RECORD}
      </p>
      <p data-field="terms">{info?.terms ? info.terms : TERMS_NOT_ON_RECORD}</p>
      {href ? (
        <p>
          <a href={href} rel="noreferrer noopener">
            {href}
          </a>
        </p>
      ) : null}
      <p data-field="storage" className="chip">
        {entry.storable ? RECORDED_HERE : NOT_STORED_HERE}
      </p>
    </li>
  );
}
