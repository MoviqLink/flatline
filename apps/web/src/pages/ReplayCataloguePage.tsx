import type { ReactElement } from "react";
import { CATALOGUE_UNAVAILABLE, NO_REPLAY_BUILT } from "../copy/copy.js";
import { CatalogueRow } from "../catalogue/CatalogueRow.js";
import { useCatalog } from "../data/CatalogContext.js";

export function ReplayCataloguePage(): ReactElement {
  const catalog = useCatalog();
  let body: ReactElement;
  if (catalog.status === "loading") {
    body = <p>Loading the catalogue</p>;
  } else if (
    catalog.status === "missing" ||
    (catalog.status === "ready" && catalog.value.events.length === 0)
  ) {
    body = <p>{NO_REPLAY_BUILT}</p>;
  } else if (catalog.status === "ready") {
    body = (
      <ul className="catalogue-list">
        {catalog.value.events.map((e) => (
          <CatalogueRow key={e.id} entry={e} />
        ))}
      </ul>
    );
  } else {
    body = (
      <p>
        {CATALOGUE_UNAVAILABLE}: {catalog.reason}
      </p>
    );
  }
  return (
    <section className="catalogue-page">
      <h1>Replays</h1>
      {body}
    </section>
  );
}
