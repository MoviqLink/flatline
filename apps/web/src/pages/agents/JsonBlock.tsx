import { useState, type ReactElement } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { Notice } from "../../ui/Notice.js";

export const STATE_PATH = "/api/v1/state.json";
const MAX_LINES = 30;

/** At most 30 lines of one zone, as printed text. */
export function zoneExcerpt(state: unknown): string {
  const zones = (state as { zones?: Record<string, unknown> }).zones ?? {};
  const code = Object.keys(zones)[0];
  if (code === undefined) return "No zone in the file.";
  return JSON.stringify({ [code]: zones[code] }, null, 2)
    .split("\n")
    .slice(0, MAX_LINES)
    .join("\n");
}

export function JsonBlock(): ReactElement {
  const { t } = useLanguage();
  const fetchImpl = useFetch();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const show = (): void => {
    setFailed(false);
    fetchImpl(STATE_PATH)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no file"))))
      .then((j: unknown) => setText(zoneExcerpt(j)))
      .catch(() => setFailed(true));
  };
  return (
    <section className="card">
      <h3>{t("The JSON file")}</h3>
      <p>
        {t("Address:")} <code className="mono">{STATE_PATH}</code>
        {t(
          ". The reading, the zones, the grid, the devices and the sources, every figure with its source and certainty.",
        )}
      </p>
      <button type="button" className="button" onClick={show}>
        {t("Show one zone")}
      </button>
      {failed && <Notice>The file could not be read.</Notice>}
      {text !== null && (
        <pre className="mono desk-line" data-agents="excerpt">
          {text === "No zone in the file." ? t(text) : text}
        </pre>
      )}
    </section>
  );
}
