import type { ReactElement } from "react";
import { NO_SUCH_REPLAY, PAGE_NOT_FOUND } from "../copy/copy.js";
import { Link } from "../router/Router.js";

export function NotFoundPage(): ReactElement {
  return (
    <section>
      <h1>{PAGE_NOT_FOUND}</h1>
      <p>
        <Link href="/">Home</Link>
      </p>
      <p>
        <Link href="/replay">Replay catalogue</Link>
      </p>
    </section>
  );
}

export function NoReplayPage(): ReactElement {
  return (
    <section>
      <h1>{NO_SUCH_REPLAY}</h1>
      <p>
        <Link href="/replay">Replay catalogue</Link>
      </p>
    </section>
  );
}
