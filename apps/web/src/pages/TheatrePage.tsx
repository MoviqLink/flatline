import { useEffect, useState, type ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import {
  BUNDLE_INVALID,
  CATALOGUE_UNAVAILABLE,
  NO_REPLAY_BUILT,
  NO_SUCH_REPLAY,
} from "../copy/copy.js";
import { BundleProvider } from "../data/BundleContext.js";
import { defaultFetch, toState, useCatalog, type LoadState } from "../data/CatalogContext.js";
import { loadBundle, type FetchLike } from "../data/loaders.js";
import { Theatre } from "../theatre/Theatre.js";

/** Brief loading state: plain text, no spinner. The empty rail is already on screen. */
function Loading(props: { readonly eventId: string }): ReactElement {
  return (
    <section className="theatre" data-event-id={props.eventId}>
      <nav className="rail" aria-label="Zones">
        <h2>Zones</h2>
        <p>Loading</p>
      </nav>
    </section>
  );
}

function useBundleLoad(bundlePath: string | null, fetchImpl: FetchLike): LoadState<ReplayBundle> {
  const [state, setState] = useState<LoadState<ReplayBundle>>({ status: "loading" });
  useEffect(() => {
    if (bundlePath === null) return;
    let live = true;
    setState({ status: "loading" });
    void loadBundle(bundlePath, fetchImpl).then((r) => {
      if (live) setState(toState(r));
    });
    return () => {
      live = false;
    };
  }, [bundlePath, fetchImpl]);
  return state;
}

export function TheatrePage(props: {
  readonly eventId: string;
  readonly fetchImpl?: FetchLike;
}): ReactElement {
  const catalog = useCatalog();
  const entry =
    catalog.status === "ready"
      ? (catalog.value.events.find((e) => e.id === props.eventId) ?? null)
      : null;
  const fetchImpl = props.fetchImpl ?? defaultFetch;
  const bundle = useBundleLoad(entry?.bundlePath ?? null, fetchImpl);

  if (catalog.status === "missing") return <p>{NO_REPLAY_BUILT}</p>;
  if (catalog.status === "invalid" || catalog.status === "unreachable") {
    return <p>{`${CATALOGUE_UNAVAILABLE}: ${catalog.reason}`}</p>;
  }
  if (catalog.status === "ready" && entry === null) return <p>{NO_SUCH_REPLAY}</p>;
  if (bundle.status === "ready") {
    return (
      <BundleProvider key={props.eventId} bundle={bundle.value}>
        <Theatre eventId={props.eventId} fetchImpl={fetchImpl} />
      </BundleProvider>
    );
  }
  if (bundle.status === "invalid") return <p>{`${BUNDLE_INVALID}: ${bundle.reason}`}</p>;
  if (bundle.status === "missing") return <p>{NO_REPLAY_BUILT}</p>;
  if (bundle.status === "unreachable") return <p>{`${CATALOGUE_UNAVAILABLE}: ${bundle.reason}`}</p>;
  // Still loading: show the page shell, so the rail is present.
  return <Loading eventId={props.eventId} />;
}
