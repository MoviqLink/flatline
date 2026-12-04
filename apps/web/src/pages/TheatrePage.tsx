import { useEffect, useState, type ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import {
  BUNDLE_INVALID,
  CATALOGUE_UNAVAILABLE,
  NO_REPLAY_BUILT,
  NO_SUCH_REPLAY,
} from "../copy/copy.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { BundleProvider } from "../data/BundleContext.js";
import { defaultFetch, toState, useCatalog, type LoadState } from "../data/CatalogContext.js";
import { loadBundle, type FetchLike } from "../data/loaders.js";
import { InteractiveReplay, usePublishedReplays } from "../theatre/InteractiveReplay.js";
import { useRouter } from "../router/Router.js";
import { isCinema } from "../router/cinema.js";
import { Theatre } from "../theatre/Theatre.js";
import { Notice, Skeleton } from "../ui/Notice.js";

function Failed(props: { readonly text: string; readonly reason?: string }): ReactElement {
  const { t } = useLanguage();
  return (
    <div className="page">
      <Notice>
        <>
          {t(props.text)}
          {props.reason === undefined ? "" : `: ${props.reason}`}
        </>
      </Notice>
    </div>
  );
}

/** Brief loading state: plain text, no spinner. The empty rail is already on screen. */
function Loading(props: { readonly eventId: string }): ReactElement {
  const { t } = useLanguage();
  return (
    <section className="theatre" data-event-id={props.eventId}>
      <nav className="rail" aria-label={t("Zones")}>
        <h2>{t("Zones")}</h2>
        <Skeleton rows={4} />
      </nav>
    </section>
  );
}

function useBundleLoad(bundlePath: string | null, fetchImpl: FetchLike): LoadState<ReplayBundle> {
  const [loaded, setLoaded] = useState<{ path: string; state: LoadState<ReplayBundle> } | null>(
    null,
  );
  useEffect(() => {
    if (bundlePath === null) return;
    let live = true;
    void loadBundle(bundlePath, fetchImpl).then((r) => {
      if (live) setLoaded({ path: bundlePath, state: toState(r) });
    });
    return () => {
      live = false;
    };
  }, [bundlePath, fetchImpl]);
  return loaded !== null && loaded.path === bundlePath ? loaded.state : { status: "loading" };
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
  const { search } = useRouter();
  // Keep the technical player mounted when Escape leaves cinema mode.
  const [openedInCinema] = useState(() => isCinema(search));
  const interactive =
    !openedInCinema && !isCinema(search) && new URLSearchParams(search).get("vista") !== "tecnica";
  const published = usePublishedReplays(fetchImpl, interactive);
  const ready = entry !== null && interactive && published?.has(entry.id) === true;
  const waiting = interactive && published === null;
  const bundle = useBundleLoad(ready || waiting ? null : (entry?.bundlePath ?? null), fetchImpl);

  if (catalog.status === "missing") return <Failed text={NO_REPLAY_BUILT} />;
  if (catalog.status === "invalid" || catalog.status === "unreachable") {
    return <Failed text={CATALOGUE_UNAVAILABLE} reason={catalog.reason} />;
  }
  if (catalog.status === "ready" && entry === null) return <Failed text={NO_SUCH_REPLAY} />;
  if (ready) return <InteractiveReplay entry={entry} />;
  if (bundle.status === "ready") {
    return (
      <BundleProvider key={props.eventId} bundle={bundle.value}>
        <Theatre eventId={props.eventId} fetchImpl={fetchImpl} />
      </BundleProvider>
    );
  }
  if (bundle.status === "invalid") return <Failed text={BUNDLE_INVALID} reason={bundle.reason} />;
  if (bundle.status === "missing") return <Failed text={NO_REPLAY_BUILT} />;
  if (bundle.status === "unreachable")
    return <Failed text={CATALOGUE_UNAVAILABLE} reason={bundle.reason} />;
  // Still loading: show the page shell, so the rail is present.
  return <Loading eventId={props.eventId} />;
}
