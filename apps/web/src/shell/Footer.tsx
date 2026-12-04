import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Link } from "../router/Router.js";
import "../styles/site-footer.css";

export function Footer(): ReactElement {
  const { t } = useLanguage();
  return (
    <footer className="site-footer">
      <div>
        <p>{t("Flatline · MIT licence")}</p>
        <nav aria-label={t("Site information")}>
          <Link href="/sources">{t("Credits")}</Link>
          <Link href="/contacto">{t("Contact")}</Link>
          <Link href="/privacidad">{t("Privacy")}</Link>
        </nav>
      </div>
    </footer>
  );
}
