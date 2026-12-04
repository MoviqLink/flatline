import { useEffect, useRef, useState, type ReactElement } from "react";
import type { CatalogIndex } from "@flatline/catalog-types";
import type { FetchLike } from "../data/loaders.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Link, useRouter } from "../router/Router.js";
import { useReportSimulation } from "../shell/simulation.js";
import "./interactive-replay.css";

type EventEntry = CatalogIndex["events"][number];

export function usePublishedReplays(fetchImpl: FetchLike, enabled: boolean) {
  const [published, setPublished] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetchImpl("/repeticiones/index.json")
      .then(async (response) => {
        if (!response.ok) return [];
        const value = (await response.json()) as { readonly events?: unknown };
        return Array.isArray(value?.events)
          ? value.events.filter((id): id is string => typeof id === "string")
          : [];
      })
      .catch(() => [] as string[])
      .then((events) => {
        if (active) setPublished(new Set(events));
      });
    return () => {
      active = false;
    };
  }, [enabled, fetchImpl]);
  return published;
}

export function InteractiveReplay({ entry }: { readonly entry: EventEntry }): ReactElement {
  const { language, t } = useLanguage();
  const { pathname, search } = useRouter();
  const iframe = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(820);
  const technical = new URLSearchParams(search);
  technical.set("vista", "tecnica");
  useReportSimulation(entry.kind === "simulation");

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== iframe.current?.contentWindow)
        return;
      const data = event.data as { readonly type?: string; readonly height?: number } | null;
      if (data?.type === "flatline:replay-height" && Number.isFinite(data.height)) {
        const height = data.height ?? 820;
        setHeight(Math.ceil(Math.min(12_000, Math.max(360, height))));
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  const asset = "/repeticiones/" + encodeURIComponent(entry.id) + ".html";
  const fit = () => {
    const document = iframe.current?.contentDocument;
    if (!document) return;
    const main = document.querySelector("main");
    if (main) setHeight(Math.ceil(Math.max(360, main.getBoundingClientRect().bottom + 24)));
  };

  return (
    <section className="interactive-replay" aria-label={t(entry.name)}>
      <iframe
        key={entry.id + language}
        ref={iframe}
        title={t(entry.name)}
        src={asset + "?embed=1&lang=" + language}
        onLoad={fit}
        style={{ height }}
      />
      <div className="interactive-replay-links">
        <a href={entry.id === "iberia" ? "/repeticion-iberica.html" : asset}>
          {t("Open the standalone replay")}
        </a>
        <Link href={pathname + "?" + technical.toString()}>
          {t("Technical replay and event record")}
        </Link>
      </div>
    </section>
  );
}
