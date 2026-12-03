import type { ReactElement, ReactNode } from "react";
import { useRouter } from "../router/Router.js";
import { Footer } from "./Footer.js";
import { menuKeyOf, pageKeyOf } from "./page-key.js";
import { TopBar } from "./TopBar.js";
import { usePageMeta } from "./usePageMeta.js";

/** Top bar, the page, footer. The menu marks Blackout history as current while a replay is open. */
export function Frame(props: { readonly children: ReactNode }): ReactElement {
  const { route } = useRouter();
  const key = pageKeyOf(route);
  usePageMeta(key);
  return (
    <>
      <TopBar page={menuKeyOf(route)} overHero={route.page === "home"} />
      <main className="page-main">{props.children}</main>
      <Footer />
    </>
  );
}
