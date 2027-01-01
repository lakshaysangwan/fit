import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./lib/install";
import { NotifyProvider } from "./lib/notify";
import { SessionProvider } from "./lib/session";
import { theme } from "./theme";

// Asks the browser not to clear workouts that are still waiting to upload when the device runs low on space.
void navigator.storage?.persist?.();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* public/theme.js has already applied the chosen mode, and keeps the browser's own bars in step with it. */}
    <ThemeProvider theme={theme} defaultMode="system" noSsr>
      {/* Scrollbars, date pickers and other parts drawn by the browser follow the mode too. */}
      <CssBaseline enableColorScheme />
      <NotifyProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </NotifyProvider>
    </ThemeProvider>
  </StrictMode>,
);
