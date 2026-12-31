import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";

// Locally bundled Typography Upgrade fonts (zero external CDNs)
import "@fontsource/cairo/arabic-700.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-500.css";

import App from "./App";
import "./styles.css";

const FaceDebugPage = lazy(() => import("./pages/FaceDebugPage"));
const isFaceDebugRoute =
  window.location.pathname.replace(/\/+$/, "") === "/face-debug";

// Register Service Worker in production only
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/service-worker.js", { updateViaCache: "none" })
      .catch(() => {
        // Ignore registration failures in sandboxed iframes
      });
  });
}

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      {isFaceDebugRoute ? (
        <Suspense fallback={<div className="face-debug-page">Loading /face-debug...</div>}>
          <FaceDebugPage />
        </Suspense>
      ) : (
        <App />
      )}
    </StrictMode>
  );
}
