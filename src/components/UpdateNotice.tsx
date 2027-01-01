import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useRegisterSW } from "virtual:pwa-register/react";
import { WIDE } from "@/theme";

const CHECK_EVERY_MS = 3_600_000;

/** Offers a new version when one is ready. AppShell hides this during a workout, so nothing interrupts a set. */
export function UpdateNotice({ isHidden }: { isHidden: boolean }) {
  const {
    needRefresh: [isReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => {
      if (registration) window.setInterval(() => void registration.update().catch(() => undefined), CHECK_EVERY_MS);
    },
  });
  if (!isReady || isHidden) return null;
  return (
    <Box
      role="status"
      sx={{
        display: "flex",
        // The navigation rail on a wide screen has room for a few words below each other.
        flexDirection: { [WIDE]: "column" },
        alignItems: "center",
        justifyContent: "space-between",
        pl: { xs: 2, [WIDE]: 0.5 },
        pr: 0.5,
        pt: { [WIDE]: 1 },
        borderRadius: 3,
        bgcolor: "background.paper",
        fontSize: { [WIDE]: "0.75rem" },
        textAlign: { [WIDE]: "center" },
      }}
    >
      A new version is ready
      <Button onClick={() => void updateServiceWorker(true)} sx={{ paddingInline: 1 }}>
        Update
      </Button>
    </Box>
  );
}
