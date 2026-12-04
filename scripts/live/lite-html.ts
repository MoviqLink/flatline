import { liteTranslator, type LiteLanguage } from "./lite-copy.ts";

// HTML pieces of the light pages: plain HTML, no script, no external resource, no image, system
// fonts, colours inlined. Every string that comes from data is escaped, cut to a limit and kept
// free of "http://" and "https://", so that a page is bounded and requests nothing.
export const MAX_TEXT = 120;
export const MAX_ITEMS = 8;
export const MAX_ITEM_TEXT = 50;
export const WATCH_COLOUR = "#FFB05C";
export const CONFIRMED_COLOUR = "#FF5C3C";

export function esc(value: string, limit: number = MAX_TEXT): string {
  return value
    .replace(/https?:\/\//gi, "")
    .slice(0, limit)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const CSS =
  "body{margin:0;background:#070A10;color:#ECF0F4;font:16px/1.5 system-ui,sans-serif}" +
  "main{max-width:40rem;margin:0 auto;padding:1rem}" +
  ".lite-nav{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;margin-bottom:.75rem}" +
  ".lite-home{display:inline-block;color:#FFB05C}" +
  "a{color:#ECF0F4}h1{font-size:1.25rem;margin:.2rem 0}h2{font-size:1rem;margin:1rem 0 .3rem}" +
  "pre{white-space:pre-wrap;word-break:break-all;margin:0}" +
  "ul{padding-left:1.1rem;margin:.2rem 0}" +
  ".watch{color:#FFB05C;border-left:4px dashed #FFB05C;padding-left:.5rem}" +
  ".confirmed{color:#FF5C3C;border-left:4px solid #FF5C3C;padding-left:.5rem}" +
  ".none,.no_reading{border-left:4px solid #5B6475;padding-left:.5rem}" +
  "small{opacity:.8}";

export function layout(
  title: string,
  body: string,
  refreshSeconds: number | null,
  language: LiteLanguage,
  page: string,
): string {
  const es = language === "es";
  const variant = page === "index.html" ? "" : esc(page);
  const switchLink = es
    ? '<a href="/lite/' + variant + '" hreflang="en" lang="en">English</a>'
    : '<a href="/lite/es/' + variant + '" hreflang="es" lang="es">Español</a>';
  const home = liteTranslator(language)("Flatline home");
  const refresh =
    refreshSeconds === null
      ? ""
      : `<meta http-equiv="refresh" content="${String(refreshSeconds)}">`;
  return (
    `<!doctype html><html lang="${language}"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">${refresh}` +
    `<title>${esc(title)}</title><style>${CSS}</style></head><body><main>` +
    `<nav class="lite-nav"><a class="lite-home" href="/">← ${home}</a>${switchLink}</nav>${body}</main></body></html>\n`
  );
}

export const items = (
  list: readonly string[],
  limit: number = MAX_ITEM_TEXT,
  empty = "None.",
): string =>
  list.length === 0
    ? `<p>${esc(empty)}</p>`
    : `<ul>${list
        .slice(0, MAX_ITEMS)
        .map((x) => `<li>${esc(x, limit)}</li>`)
        .join("")}</ul>`;

export const iso = (epoch: number): string =>
  new Date(epoch * 1000).toISOString().replace(".000Z", "Z").replace(/:00Z$/, "Z");
