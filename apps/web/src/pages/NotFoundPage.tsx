import type { ReactElement } from "react";
import { Words } from "../copy/word-rule.js";
import { NO_SUCH_REPLAY, PAGE_NOT_FOUND } from "../copy/copy.js";
import { Link } from "../router/Router.js";
import { Notice } from "../ui/Notice.js";
import { PageHead } from "../ui/PageHead.js";

export function NotFoundPage(): ReactElement {
  return (
    <div className="page">
      <PageHead page="not-found" title={PAGE_NOT_FOUND} />
      <p>
        <Link href="/" className="button" data-main="true">
          <Words text="Overview" />
        </Link>
      </p>
    </div>
  );
}

export function NoReplayPage(): ReactElement {
  return (
    <div className="page">
      <PageHead
        page="not-found"
        title={NO_SUCH_REPLAY}
        lede="This replay is not in the catalogue."
      />
      <Notice>Pick one from the list.</Notice>
      <p>
        <Link href="/history" className="button" data-main="true">
          <Words text="Replay catalogue" />
        </Link>
      </p>
    </div>
  );
}
