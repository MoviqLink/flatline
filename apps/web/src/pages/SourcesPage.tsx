import { useEffect, useState, type ReactElement } from "react";
import { WITNESS_REGISTRY } from "@flatline/adapters";
import { PageHead } from "../ui/PageHead.js";
import { Section } from "../ui/Section.js";
import { HowItKnows } from "./method/HowItKnows.js";
import { WitnessRow, lacksTerms } from "../sources/WitnessRow.js";
import { readSourcesFile, type SourcesFile, type WitnessEntryView } from "../sources/types.js";

export const NATURAL_EARTH_CREDIT = "Made with Natural Earth";
export const ISC_NOTICE =
  "The world-atlas package is distributed under the ISC licence. Natural Earth data is in the public domain.";

/** One row per entry. The pure part of the page, also used by tests. */
export function SourcesList({
  entries,
  sources,
  settled = true,
}: {
  entries: readonly WitnessEntryView[];
  sources: SourcesFile | null;
  /** False until the request for sources.json has ended: nothing is logged before that. */
  settled?: boolean;
}): ReactElement {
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
    <ul aria-label="Witnesses" className="card-grid">
      {rows.map((r) => (
        <WitnessRow key={r.key} entry={r.entry} info={r.info} />
      ))}
    </ul>
  );
}

export function SourcesPage({ fetchImpl }: { fetchImpl?: typeof fetch }): ReactElement {
  const [sources, setSources] = useState<SourcesFile | null>(null);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const doFetch = fetchImpl ?? globalThis.fetch?.bind(globalThis);
    if (!doFetch) {
      setSettled(true);
      return;
    }
    let live = true;
    doFetch("/sources.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: unknown) => {
        if (live) setSources(readSourcesFile(j));
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setSettled(true);
      });
    return () => {
      live = false;
    };
  }, [fetchImpl]);
  return (
    <div className="page">
      <PageHead page="sources" />
      <HowItKnows />
      <Section
        title="Whose data it is"
        level={2}
        lede="One card per source: its credit line, its terms and where it comes from."
      >
        <SourcesList entries={WITNESS_REGISTRY} sources={sources} settled={settled} />
        <p data-field="natural-earth" className="small">
          {NATURAL_EARTH_CREDIT}
        </p>
        <p data-field="isc" className="small">
          {ISC_NOTICE}
        </p>
      </Section>
    </div>
  );
}
