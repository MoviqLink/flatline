import type { ReactElement, ReactNode } from "react";
import { useRouter } from "../router/Router.js";
import { menuKeyOf, pageKeyOf } from "./page-key.js";
import { Footer } from "./Footer.js";
import { TopBar } from "./TopBar.js";
import { usePageMeta } from "./usePageMeta.js";

/** Top bar and page. The menu marks Blackout history as current while a replay is open. */
export function Frame(props: { readonly children: ReactNode }): ReactElement {
  const { route } = useRouter();
  const key = pageKeyOf(route);
  usePageMeta(key, route.page === "grid" || route.page === "mesh" ? route.zone : undefined);
  return (
    <>
      <TopBar
        hideReading={
          route.page === "incidents" || (route.page === "grid" && route.zone !== undefined)
        }
        page={menuKeyOf(route)}
        overHero={route.page === "home"}
        historical={route.page === "theatre"}
      />
      <main className="page-main">{props.children}</main>
      <Footer />
    </>
  );
}
