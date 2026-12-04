import { zoneName } from "../copy/zone-name.js";
import { useEffect } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { PAGE_TEXT, type PageKey } from "../copy/pages.js";

/** Each page sets its own title and description. */
export function usePageMeta(key: PageKey, zone?: string): void {
  const { t, language } = useLanguage();
  useEffect(() => {
    document.title = `${zone ? zoneName(zone, language) + " · " : ""}${t(PAGE_TEXT[key].title)} · Flatline`;
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (meta === null) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = t(PAGE_TEXT[key].description);
  }, [key, zone, language, t]);
}
