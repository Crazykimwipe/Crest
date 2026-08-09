import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./shell/App.js";
import { configureServiceWorker } from "./serviceWorker.js";
import "./styles.css";

if ("serviceWorker" in navigator) {
  configureServiceWorker(navigator.serviceWorker, import.meta.env.PROD);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
