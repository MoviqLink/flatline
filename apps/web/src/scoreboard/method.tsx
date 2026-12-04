import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import type { LoadResult, FetchLike } from "../data/loaders.js";
import { METHOD_HREF, METHOD_LINK_TEXT, METHOD_UNAVAILABLE } from "./words.js";

/** method.json as the build writes it: `{ available: true, paragraphs: [..] }` or `{ available: false }`. */
export type MethodText =
  | { readonly available: true; readonly paragraphs: readonly string[] }
  | { readonly available: false };

export const METHOD_URL = "/method.json";
const UNAVAILABLE: MethodText = { available: false };

export function readMethod(input: unknown): MethodText {
  if (typeof input !== "object" || input === null) return UNAVAILABLE;
  const rec = input as { available?: unknown; paragraphs?: unknown };
  if (rec.available !== true || !Array.isArray(rec.paragraphs)) return UNAVAILABLE;
  const paragraphs = rec.paragraphs.filter(
    (p): p is string => typeof p === "string" && p.trim() !== "",
  );
  if (paragraphs.length === 0 || paragraphs.some((p) => p.trim().toLowerCase() === "not available"))
    return UNAVAILABLE;
  return { available: true, paragraphs };
}

/** Absent or unreadable method.json is "not available", never an error of the page. */
export async function loadMethod(fetchImpl: FetchLike): Promise<LoadResult<MethodText>> {
  try {
    const res = await fetchImpl(METHOD_URL);
    if (!res.ok) return { ok: true, value: UNAVAILABLE };
    return { ok: true, value: readMethod(await res.json()) };
  } catch {
    return { ok: true, value: UNAVAILABLE };
  }
}

export function MethodSection(props: {
  readonly method: MethodText | null;
  readonly title: string;
}): ReactElement {
  const { t } = useLanguage();
  const { method } = props;
  return (
    <section className="scoreboard-method" aria-label={t(props.title)}>
      <h2>{t(props.title)}</h2>
      {method !== null && method.available ? (
        method.paragraphs.slice(0, 2).map((p, i) => <p key={i}>{t(p)}</p>)
      ) : (
        <p>{t(METHOD_UNAVAILABLE)}</p>
      )}
      <p>
        <a href={METHOD_HREF}>{t(METHOD_LINK_TEXT)}</a>
      </p>
    </section>
  );
}
