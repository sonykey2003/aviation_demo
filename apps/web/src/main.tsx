import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";
import { applyBrandTheme } from "./theme/applyBrandTheme";
import { initTelemetry } from "./telemetry";
import { AuthProvider } from "./state/AuthContext";
import { BookingDraftProvider } from "./state/BookingDraftContext";
import "./styles/tokens.css";
import "./styles/global.css";

applyBrandTheme();
initTelemetry();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root element");
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <BookingDraftProvider>
          <App />
        </BookingDraftProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
