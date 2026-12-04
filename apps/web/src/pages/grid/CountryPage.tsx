import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { Link } from "../../router/Router.js";
import { ZoneBrief } from "../overview/ZoneBrief.js";

export function CountryPage({ zone }: { readonly zone: string }): ReactElement {
  const { t } = useLanguage();
  const { state, view } = useLive();
  return (
    <div className="page country-page">
      <Link href="/grid" className="country-back">
        ‹ {t("All countries")}
      </Link>
      <ZoneBrief standalone zone={zone} state={state} stale={view.freshness === "stale"} />
    </div>
  );
}
