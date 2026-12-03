import { useEffect } from "react";
import { PAGE_TEXT, documentTitle, type PageKey } from "../copy/pages.js";

/** Each page sets its own title and description. */
export function usePageMeta(key: PageKey): void {
  useEffect(() => {
    document.title = documentTitle(key);
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (meta === null) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = PAGE_TEXT[key].description;
  }, [key]);
}
