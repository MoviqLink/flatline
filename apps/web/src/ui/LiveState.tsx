import type { ReactElement } from "react";
import { Link } from "../router/Router.js";
import { useLive } from "../live/LiveContext.js";
import { Words } from "../copy/word-rule.js";
import { Notice, Skeleton } from "./Notice.js";

/** The three live states of a page that needs the reading. Returns null when the reading is fresh. */
export function LiveGate(props: { readonly what: string }): ReactElement | null {
  const { view, loading, state } = useLive();
  if (loading) return <Skeleton />;
  if (state === null) {
    return (
      <Notice>
        {view.failed ? "The live reading could not be read." : "No live reading yet."} {props.what}{" "}
        <Link href="/history">
          <Words text="Blackout history" />
        </Link>{" "}
        shows real events in the meantime.
      </Notice>
    );
  }
  if (view.freshness === "stale") {
    const when = view.generatedAt === null ? "" : new Date(view.generatedAt * 1000).toISOString();
    return (
      <Notice>
        The live reading is stale. Its time is <span className="mono">{when}</span>. Levels are
        shown grey and are not current.
      </Notice>
    );
  }
  return null;
}
