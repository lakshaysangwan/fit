import Box from "@mui/material/Box";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { native } from "@/lib/native";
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
      {/* In the Android app the page runs up behind the clock. This keeps the clock readable when a picture or text is there. */}
      {native && <Box aria-hidden sx={{ position: "fixed", inset: "0 0 auto", height: "env(safe-area-inset-top)", bgcolor: "background.default", zIndex: 1 }} />}
      <NotifyProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </NotifyProvider>
    </ThemeProvider>
  </StrictMode>,
);
