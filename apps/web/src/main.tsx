import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { FigureModeProvider } from "./shell/figure-mode.js";
import "./styles/fonts.js";
import "./styles/tokens.css";
import "./styles/base.css";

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
