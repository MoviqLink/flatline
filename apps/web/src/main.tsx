import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { missingTranslations } from "./i18n/translate.js";
import { App } from "./App.js";
import { FigureModeProvider } from "./shell/figure-mode.js";
import "./styles/fonts.js";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/type.css";
import "./styles/chip.css";
import "./styles/brief.css";
import "./styles/card.css";
import "./styles/charts.css";
import "./styles/devices.css";
import "./styles/motion.css";
import "./styles/frame.css";
import "./styles/menu.css";
import "./styles/hero.css";
import "./styles/keys.css";
import "./styles/map.css";
import "./styles/pages.css";
import "./styles/select.css";

// Inspect missing strings from the developer console when auditing a local build.
if (new URLSearchParams(location.search).get("i18n") === "missing")
  Object.defineProperty(window, "flatlineMissingTranslations", { value: missingTranslations });

const host = document.getElementById("root");
if (host === null) throw new Error("Missing #root");
createRoot(host).render(
  <StrictMode>
    {/* The only read of the build flag: pages pass this mode to Figure. */}
    <FigureModeProvider mode={import.meta.env.DEV ? "development" : "production"}>
      <App />
    </FigureModeProvider>
  </StrictMode>,
);
