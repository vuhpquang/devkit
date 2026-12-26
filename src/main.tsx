import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { Launcher } from "./app/LauncherWindow";
import { isWeb } from "./lib/platform";
import "./index.css";

// The ⌥Space launcher window loads index.html?launcher (src-tauri/tauri.conf.json).
const isLauncher = new URLSearchParams(location.search).has("launcher");
if (isLauncher) document.documentElement.classList.add("launcher");

if (isWeb) {
  document.documentElement.classList.add("web");
  if (import.meta.env.PROD) void navigator.serviceWorker?.register("/sw.js").catch(() => {});
}

// A big library that was never opened can't load offline; tools show this error as it is.
addEventListener("vite:preloadError", (e) => {
  if (isWeb && !navigator.onLine) e.payload.message = "This tool downloads its library the first time. Connect to the internet and try again.";
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isLauncher ? <Launcher /> : <App />}
  </React.StrictMode>,
);
