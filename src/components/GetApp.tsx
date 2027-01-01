import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { canBeGuest } from "@/lib/guest";
import { Row } from "./SettingsRow";

/** Every release carries the app under this name too, so the link always gives the newest one. */
export const NEWEST_APK = "https://github.com/lakshaysangwan/fit/releases/latest/download/Fit.apk";
const HINT = "Your phone will ask you to allow the install.";

/** On the website on an Android phone. Only the app itself can be used without an account, which is how it is told apart. */
export const canGetApp = () => /Android/.test(navigator.userAgent) && !canBeGuest();

/** Under the sign-in and sign-up forms. */
export function GetApp() {
  if (!canGetApp()) return null;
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
  return (
    <Row label="Get the Android app" hint={`${HINT} Sign in there with the same account.`}>
      <Button variant="contained" color="tonal" href={NEWEST_APK}>
        Download
      </Button>
    </Row>
  );
}
