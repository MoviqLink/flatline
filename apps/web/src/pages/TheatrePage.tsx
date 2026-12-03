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
import { Notice, Skeleton } from "../ui/Notice.js";

const Failed = (props: { readonly text: string }): ReactElement => (
  <div className="page">
    <Notice>{props.text}</Notice>
  </div>
);

/** Brief loading state: plain text, no spinner. The empty rail is already on screen. */
function Loading(props: { readonly eventId: string }): ReactElement {
  return (
    <section className="theatre" data-event-id={props.eventId}>
      <nav className="rail" aria-label="Zones">
        <h2>Zones</h2>
        <Skeleton rows={4} />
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

  if (catalog.status === "missing") return <Failed text={NO_REPLAY_BUILT} />;
  if (catalog.status === "invalid" || catalog.status === "unreachable") {
    return <Failed text={`${CATALOGUE_UNAVAILABLE}: ${catalog.reason}`} />;
  }
  if (catalog.status === "ready" && entry === null) return <Failed text={NO_SUCH_REPLAY} />;
  if (bundle.status === "ready") {
    return (
      <BundleProvider key={props.eventId} bundle={bundle.value}>
        <Theatre eventId={props.eventId} fetchImpl={fetchImpl} />
      </BundleProvider>
    );
  }
  if (bundle.status === "invalid") return <Failed text={`${BUNDLE_INVALID}: ${bundle.reason}`} />;
  if (bundle.status === "missing") return <Failed text={NO_REPLAY_BUILT} />;
  if (bundle.status === "unreachable")
    return <Failed text={`${CATALOGUE_UNAVAILABLE}: ${bundle.reason}`} />;
  // Still loading: show the page shell, so the rail is present.
  return <Loading eventId={props.eventId} />;
}
