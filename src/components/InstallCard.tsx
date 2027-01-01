import CloseIcon from "@mui/icons-material/CloseRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useInstall } from "@/lib/install";
import { isIos } from "@/lib/platform";

const DISMISSED_KEY = "fit.install-dismissed";

/** How to put the app on the home screen, for the phone or computer in use. Null when there is nothing to offer. */
export function useInstallHelp(): { text: string; install: (() => Promise<void>) | null } | null {
  const { installed, install } = useInstall();
  if (installed) return null;
  if (install) return { text: "Opens full screen, and works without a connection.", install };
  if (isIos) return { text: "In Safari, tap Share, then Add to Home Screen. It opens full screen, and works without a connection.", install: null };
  return null;
}

export function InstallCard() {
  const help = useInstallHelp();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) !== null);
  if (!help || dismissed) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
  };
  return (
    <Card sx={{ display: "flex", alignItems: "flex-start", pl: 2 }}>
      <Box sx={{ flex: 1, minWidth: 0, py: 2 }}>
        <Typography variant="h3" component="h2">
          Add Fit to your home screen
        </Typography>
        <Typography sx={{ color: "text.secondary" }}>{help.text}</Typography>
        {help.install && (
          <Button variant="contained" color="tonal" onClick={() => void help.install?.()} sx={{ mt: 1.5 }}>
            Install
          </Button>
        )}
      </Box>
      <IconButton aria-label="Not now" onClick={dismiss}>
        <CloseIcon />
      </IconButton>
    </Card>
  );
}
