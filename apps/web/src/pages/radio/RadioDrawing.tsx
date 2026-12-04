import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";

/** A handheld radio, the gateway, the line. Strokes only. */
export function RadioDrawing(): ReactElement {
  const { t } = useLanguage();
  return (
    <svg
      viewBox="0 0 480 120"
      width="100%"
      height="120"
      role="img"
      aria-label={t(
        "A handheld radio sends a short query to the gateway, which answers with one line of text.",
      )}
      fill="none"
      stroke="var(--signal)"
      strokeWidth="1.5"
    >
      <rect x="20" y="30" width="50" height="80" rx="2" />
      <path d="M45 30V8M30 50h20M30 62h20M30 74h20" />
      <path d="M80 60h90" strokeDasharray="4 4" />
      <rect x="180" y="35" width="100" height="50" rx="2" />
      <path d="M200 60h60M200 72h30" />
      <path d="M290 60h60" stroke="var(--light)" />
      <path d="M360 52h100M360 60h80M360 68h100" stroke="var(--light)" />
    </svg>
  );
}
