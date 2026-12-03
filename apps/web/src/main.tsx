import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { FigureModeProvider } from "./shell/figure-mode.js";
import "./styles/fonts.js";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/type.css";
import "./styles/chip.css";
import "./styles/card.css";
import "./styles/motion.css";
import "./styles/frame.css";
import "./styles/menu.css";
import "./styles/footer.css";
import "./styles/hero.css";
import "./styles/keys.css";
import "./styles/map.css";
import "./styles/pages.css";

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
