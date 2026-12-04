import { useEffect, type ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { WitnessRow, lacksTerms } from "./WitnessRow.js";
import type { SourcesFile, WitnessEntryView } from "./types.js";

/** One row per entry. The pure part of the page, also used by tests. */
export function SourcesList({
  entries,
  sources,
  settled = true,
  sourceTimes,
}: {
  entries: readonly WitnessEntryView[];
  sources: SourcesFile | null;
  /** False until the request for sources.json has ended: nothing is logged before that. */
  settled?: boolean;
  sourceTimes?: Readonly<Record<string, { readonly lastObservationAt: number | null }>> | undefined;
}): ReactElement {
  const { t } = useLanguage();
  const byId = new Map((sources?.witnesses ?? []).map((w) => [w.id, w]));
  const rows = entries.map((entry, i) => ({
    entry,
    info: byId.get(entry.id),
    key: `${entry.id}#${i}`,
  }));
  const logged = (settled ? rows : [])
    .filter((r) => lacksTerms(r.entry, r.info))
    .map((r) => r.entry.id)
    .join("\n");
  useEffect(() => {
    for (const id of logged === "" ? [] : logged.split("\n")) {
      console.error(`Sources: no credit line or terms on record for ${id}`);
    }
  }, [logged]);
  return (
    <ul aria-label={t("Witnesses")} className="credit-sources">
      {rows.map((r) => (
        <WitnessRow
          key={r.key}
          entry={r.entry}
          info={r.info}
          observedAt={sourceTimes?.[r.entry.id]?.lastObservationAt ?? undefined}
        />
      ))}
    </ul>
  );
}
