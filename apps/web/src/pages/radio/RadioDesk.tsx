import { useEffect, useMemo, useState, type ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useCatalog } from "../../data/CatalogContext.js";
import { useFetch } from "../../data/FetchContext.js";
import { loadBundle } from "../../data/loaders.js";
import { useLive } from "../../live/LiveContext.js";
import { Notice } from "../../ui/Notice.js";
import { useLiveBundle } from "../overview/useLiveBundle.js";
import { deskReply } from "./desk.js";
import { lookupFromBundle } from "./desk-lookup.js";
import "../../styles/radio.css";

const LIVE = "live";

function useReplay(path: string | null): ReplayBundle | null {
  const fetchImpl = useFetch();
  const [bundle, setBundle] = useState<ReplayBundle | null>(null);
  useEffect(() => {
    setBundle(null);
    if (path === null) return;
    let live = true;
    void loadBundle(path, fetchImpl).then((r) => live && r.ok && setBundle(r.value));
    return () => {
      live = false;
    };
  }, [path, fetchImpl]);
  return bundle;
}

const EXAMPLE_ZONE = "ES";

/** The radio desk: type what the gateway reads, see the line it would send, byte for byte. */
export function RadioDesk(): ReactElement {
  const { view } = useLive();
  const { language, t } = useLanguage();
  const catalog = useCatalog();
  const fresh = view.freshness === "fresh";
  const events = catalog.status === "ready" ? catalog.value.events : [];
  const [typed, setTyped] = useState<string | null>(null);
  const [source, setSource] = useState<string>(LIVE);
  const useLiveSource = fresh && source === LIVE;
  const liveBundle = useLiveBundle(useLiveSource);
  const entry = useLiveSource
    ? undefined
    : events.find((e) => e.id === (source === LIVE ? events[0]?.id : source));
  const replay = useReplay(entry?.bundlePath ?? null);
  const bundle = useLiveSource
    ? liveBundle.status === "ready"
      ? liveBundle.bundle
      : null
    : replay;
  // Until the visitor types, the desk shows a real answer: the short line of a zone it has.
  const zone = bundle?.zones.includes(EXAMPLE_ZONE) === true ? EXAMPLE_ZONE : bundle?.zones[0];
  const query = typed ?? (zone === undefined ? "" : `${zone} SHORT`);
  const reply = useMemo(
    () =>
      bundle === null
        ? null
        : deskReply(query, lookupFromBundle(bundle, useLiveSource ? "last" : "peak"), language),
    [bundle, query, useLiveSource, language],
  );
  return (
    <section className="card radio-desk" aria-label={t("Radio desk")}>
      <h2>{t("Radio desk")}</h2>
      <p className="small">
        {t(
          "Try ES SHORT to see the status of Spain in one line. Your message stays in this browser and only changes the reply you see below.",
        )}
      </p>
      <label className="label" htmlFor="desk-query">
        {t("Test message")}
      </label>
      <input
        id="desk-query"
        className="mono desk-input"
        value={query}
        onChange={(e) => setTyped(e.target.value)}
        spellCheck={false}
        autoComplete="off"
      />
      <label className="label" htmlFor="desk-source">
        {t("Answer from")}
      </label>
      <select id="desk-source" value={source} onChange={(e) => setSource(e.target.value)}>
        {fresh && <option value={LIVE}>{t("The live reading")}</option>}
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {t("Replay: {event}", { event: t(e.name) })}
          </option>
        ))}
      </select>
      {!fresh && (
        <p className="small">
          {t("The live reading is not fresh, so the desk answers from a replay.")}
        </p>
      )}
      {reply === null ? (
        <Notice>Loading the data the gateway would read.</Notice>
      ) : (
        <div data-desk="reply">
          {reply.lines.map((line, i) => (
            <div key={i}>
              <pre className="mono desk-line" data-desk="line">
                {line}
              </pre>
              <p className="small mono" data-desk="size">
                {t("{count} bytes of {limit}", { count: reply.bytes[i] ?? "", limit: reply.limit })}
              </p>
            </div>
          ))}
          {reply.decoded !== null ? (
            <dl className="desk-fields" aria-label={t("The line, field by field")}>
              {reply.decoded.map((f, i) => (
                <div key={i}>
                  <dt className="mono">{f.token}</dt>
                  <dd>{f.words}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="small">{t("This reply is plain text, not an answer line.")}</p>
          )}
        </div>
      )}
    </section>
  );
}
