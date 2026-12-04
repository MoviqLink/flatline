import { useEffect, useState, type ReactElement } from "react";
import { useFetch } from "../data/FetchContext.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Link } from "../router/Router.js";
import { PageHead } from "../ui/PageHead.js";

export function ContactPage(): ReactElement {
  const { t } = useLanguage();
  const fetchImpl = useFetch();
  const [email, setEmail] = useState<string>();

  useEffect(() => {
    if (!["127.0.0.1", "localhost"].includes(window.location.hostname)) return;
    const controller = new AbortController();
    void fetchImpl("/assets/contact.local.json", { signal: controller.signal })
      .then(async (response) => (response.ok ? ((await response.json()) as unknown) : undefined))
      .then((data) => {
        if (controller.signal.aborted || !data || typeof data !== "object" || !("email" in data))
          return;
        const value = data.email;
        if (typeof value === "string" && /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(value))
          setEmail(value);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [fetchImpl]);

  return (
    <div className="page">
      <PageHead page="contact" />
      <section className="card">
        <h2>{t("Contact channel")}</h2>
        <p>
          {email ? (
            <a href={"mailto:" + email}>{email}</a>
          ) : (
            <a href="/api/contact/issue-tracker">{t("Repository issues")}</a>
          )}
        </p>
      </section>
    </div>
  );
}

export function PrivacyPage(): ReactElement {
  const { t, language } = useLanguage();
  const regulation =
    language === "es"
      ? "https://eur-lex.europa.eu/eli/reg/2016/679/oj/spa"
      : "https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng";

  return (
    <div className="page">
      <PageHead page="privacy" />
      <section className="card">
        <h2>{t("When you browse")}</h2>
        <p>
          {t(
            "Flatline does not use advertising, visitor analytics or tracking cookies. The application does not store visitors’ IP addresses. Your language choice is saved in your browser and stays on your device.",
          )}
        </p>
      </section>
      <section className="card">
        <h2>{t("Monitoring data")}</h2>
        <p>
          {t(
            "Flatline shows measurements from public sources and voluntary monitoring devices. Credits explain where the measurements come from.",
          )}{" "}
          <Link href="/sources">{t("Credits")}</Link>
        </p>
      </section>
      <section className="card">
        <h2>{t("Data protection in the European Union")}</h2>
        <p>
          {t(
            "Where it applies, the General Data Protection Regulation gives you rights over your personal data, including access, correction and deletion under the conditions set out in the regulation.",
          )}{" "}
          <a href={regulation} referrerPolicy="no-referrer">
            {t("Regulation (EU) 2016/679")}
          </a>
        </p>
      </section>
    </div>
  );
}
