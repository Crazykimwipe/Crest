import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./shell/App.js";
import { configureServiceWorker } from "./serviceWorker.js";
import { applyTheme, resolveInitialTheme } from "./shell/theme.js";
import "./styles.css";

const initialTheme = resolveInitialTheme(document.documentElement.dataset["theme"] ?? null);
applyTheme(document.documentElement, initialTheme);

if ("serviceWorker" in navigator) {
  configureServiceWorker(navigator.serviceWorker, import.meta.env.PROD);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App initialTheme={initialTheme} />
  </StrictMode>,
);
