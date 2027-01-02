import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { APP_NAME } from "@shared/app";
import { canBeGuest } from "@/lib/guest";
import { useInstalledApp } from "@/lib/installedApp";
import { Row } from "./SettingsRow";
import { Notice } from "./UpdateNotice";

/** Every release carries the app under this name too, so the link always gives the newest one. */
export const NEWEST_APK = "https://github.com/lakshaysangwan/fit/releases/latest/download/Fit.apk";
const HINT = "Your phone will ask you to allow the install.";

/** On the website on an Android phone. Only the app itself can be used without an account, which is how it is told apart. */
export const canGetApp = () => /Android/.test(navigator.userAgent) && !canBeGuest();

/** Opens the app, or the download when it was uninstalled in the meantime. Every version that takes links knows /login, and shows Today instead when someone is signed in. Chrome only follows this after a tap. */
const OPEN_APP = `intent://fit.lakshaysangwan.dev/login#Intent;scheme=https;package=dev.lakshaysangwan.fit;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(NEWEST_APK)};end`;

const DISMISSED_KEY = "fit.open-in-app-dismissed";

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

/** On Today, for a phone that has the app. Closing it is remembered by this browser; Settings keeps the way in. */
export function OpenInApp() {
  const isInstalled = useInstalledApp();
  const [isDismissed, setDismissed] = useState(wasDismissed);
  if (!isInstalled || isDismissed || !canGetApp()) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Storage can be full or switched off. The notice still stays away until the page is loaded again.
    }
  };
  return <Notice text={`${APP_NAME} is on this phone`} button="Open in app" href={OPEN_APP} dismiss={dismiss} />;
}

/** Under the sign-in and sign-up forms. */
export function GetApp() {
  const isInstalled = useInstalledApp();
  if (!canGetApp()) return null;
  if (isInstalled) return <Button href={OPEN_APP}>Open in app</Button>;
  return (
    <Box sx={{ display: "grid", justifyItems: "center", textAlign: "center" }}>
      <Button href={NEWEST_APK}>Get the Android app</Button>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {HINT}
      </Typography>
    </Box>
  );
}

/** In Settings, in place of the help for adding the website to the home screen. */
export function GetAppRow() {
  const isInstalled = useInstalledApp();
  return (
    <Row label={isInstalled ? "Fit is installed on this phone" : "Get the Android app"} hint={isInstalled ? undefined : `${HINT} Sign in there with the same account.`}>
      <Button variant="contained" color="tonal" href={isInstalled ? OPEN_APP : NEWEST_APK}>
        {isInstalled ? "Open in app" : "Download"}
      </Button>
    </Row>
  );
}
