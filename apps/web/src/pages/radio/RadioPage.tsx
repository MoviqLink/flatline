import type { ReactElement } from "react";
import { PageHead } from "../../ui/PageHead.js";
import { RadioDesk } from "./RadioDesk.js";
import { RadioDrawing } from "./RadioDrawing.js";

const SENTENCE =
  "The whole answer for a zone fits in one line of text, short enough for one message on a low-rate radio link. Open to citizens and to emergency services.";

export function RadioPage(): ReactElement {
  return (
    <div className="page">
      <PageHead page="radio" extra={SENTENCE} />
      <RadioDesk />
      <RadioDrawing />
      <div className="button-row">
        <a className="button" href="/lite">
          Text version
        </a>
        <details className="fold">
          <summary>The field node, as designed</summary>
          <p>
            A node is a small computer on a battery and a solar panel. It is a sentinel with no
            screen: it watches whether mains power is present and reports the change, during the
            outage and after it. It is a design that has not been tested in the field.
          </p>
        </details>
      </div>
    </div>
  );
}
