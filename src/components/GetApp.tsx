import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { canBeGuest } from "@/lib/guest";
import { useInstalledApp } from "@/lib/installedApp";
import { Row } from "./SettingsRow";

/** Every release carries the app under this name too, so the link always gives the newest one. */
export const NEWEST_APK = "https://github.com/lakshaysangwan/fit/releases/latest/download/Fit.apk";
const HINT = "Your phone will ask you to allow the install.";

/** On the website on an Android phone. Only the app itself can be used without an account, which is how it is told apart. */
export const canGetApp = () => /Android/.test(navigator.userAgent) && !canBeGuest();

/** Opens the app, and leads to the download when it was uninstalled in the meantime. Chrome only follows this after a tap. */
const OPEN_APP = `intent://fit.lakshaysangwan.dev/#Intent;scheme=https;package=dev.lakshaysangwan.fit;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(NEWEST_APK)};end`;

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
