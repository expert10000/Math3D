import {KernelLabWeb,webLabTarget} from "./components/KernelLabWeb";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { GraphWebHost } from "./graph2d/GraphWebHost";
import "./index.css";
import { installWebWorkerProxyBridge } from "./services/webWorkerProxyBridge";
import { readBrowserThemePreference, resolveTheme, systemPrefersDark } from "./themePreference";
import { recoverDurableProjectLibrary } from "./projects/projectLibrary";
import { setSha256Accelerator } from "@math3d/core";

setSha256Accelerator(window.appRuntime?.sha256Hex);
if (window.projectDurability) {
  try {
    const recovery = recoverDurableProjectLibrary(localStorage, window.projectDurability.read());
    if (recovery.error) console.error("Durable Project recovery refused:", recovery.error);
  } catch (error) { console.error("Durable Project recovery unavailable:", error); }
}

document.documentElement.dataset.theme = resolveTheme(readBrowserThemePreference(), systemPrefersDark());

const ignoredResizeObserverMessages = new Set([
  "ResizeObserver loop completed with undelivered notifications.",
  "ResizeObserver loop limit exceeded",
]);

window.addEventListener(
  "error",
  (event) => {
    if (ignoredResizeObserverMessages.has(event.message)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

installWebWorkerProxyBridge();

const labTarget=webLabTarget();
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {labTarget?<KernelLabWeb target={labTarget}><GraphWebHost /></KernelLabWeb>:<App />}
  </React.StrictMode>
);
