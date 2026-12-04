import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import "./local-node.css";

export function UpsGuideLink(): ReactElement {
  const { t, language } = useLanguage();
  return (
    <a className="button" href={"/guides/ups.html#" + language}>
      {t("Open the local node setup guide")}
    </a>
  );
}

export function LocalNodeGuide(): ReactElement {
  const { t } = useLanguage();
  return (
    <section className="card local-node-guide" aria-labelledby="local-node">
      <div>
        <h2 id="local-node">{t("Measure mains power at your site")}</h2>
        <p>
          {t(
            "A local node uses a UPS to record when mains power fails and when it returns. If the internet link drops at the same time, the node saves the readings with their original timestamps.",
          )}
        </p>
        <p className="small">{t("Experimental setup for volunteers")}</p>
      </div>
      <UpsGuideLink />
    </section>
  );
}
