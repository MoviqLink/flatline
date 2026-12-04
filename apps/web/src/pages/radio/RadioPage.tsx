import type { ReactElement } from "react";
import { litePath } from "../../copy/pages.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { PageHead } from "../../ui/PageHead.js";
import { RadioDesk } from "./RadioDesk.js";
import { RadioDrawing } from "./RadioDrawing.js";

export function RadioPage(): ReactElement {
  const { language, t } = useLanguage();
  return (
    <div className="page">
      <PageHead page="radio" />
      <RadioDesk />
      <RadioDrawing />
      <div className="button-row">
        <a className="button" href={litePath(language)}>
          {t("Text version")}
        </a>
        <details className="fold">
          <summary>{t("The field node, as designed")}</summary>
          <p>
            {t(
              "A node is a small computer on a battery and a solar panel. It is a sentinel with no screen: it watches whether mains power is present and reports the change, during the outage and after it. It is a design that has not been tested in the field.",
            )}
          </p>
        </details>
      </div>
    </div>
  );
}
