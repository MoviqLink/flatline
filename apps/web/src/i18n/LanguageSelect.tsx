import type { ReactElement } from "react";
import { useLanguage } from "./LanguageContext.js";
import "./language.css";

export function LanguageSelect(): ReactElement {
  const { language, t, setLanguage } = useLanguage();
  return (
    <select
      className="language-select"
      aria-label={t("Language")}
      value={language}
      onChange={(event) => setLanguage(event.currentTarget.value === "es" ? "es" : "en")}
    >
      <option value="en" lang="en" aria-label="English">
        EN
      </option>
      <option value="es" lang="es" aria-label="Español">
        ES
      </option>
    </select>
  );
}
