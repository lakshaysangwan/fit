import CloseIcon from "@mui/icons-material/CloseRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import type { ReactNode } from "react";
import { useUpdate, type Update } from "@/lib/update";
import { WIDE } from "@/theme";

/** One line between the page and the navigation, with one thing to do and, if it can wait, a way to close it. */
export function Notice({ text, button, href, onClick, dismiss }: Update) {
  return (
    <Box
      role="status"
      sx={{
        display: "flex",
        // The navigation rail on a wide screen has room for a few words below each other.
        flexDirection: { [WIDE]: "column" },
        alignItems: "center",
        pl: { xs: 2, [WIDE]: 0.5 },
        pr: 0.5,
        pt: { [WIDE]: 1 },
        borderRadius: 3,
        bgcolor: "background.paper",
        fontSize: { [WIDE]: "0.75rem" },
        textAlign: { [WIDE]: "center" },
      }}
    >
      <Box sx={{ flex: { xs: 1, [WIDE]: "none" } }}>{text}</Box>
      <Button {...(href ? { href, ...(href.startsWith("http") && { target: "_blank", rel: "noopener" }) } : { onClick })} sx={{ paddingInline: 1 }}>
        {button}
      </Button>
      {dismiss && (
        <IconButton aria-label="Not now" onClick={dismiss}>
          <CloseIcon />
        </IconButton>
      )}
    </Box>
  );
}

/** Offers a new version when there is one, and `otherwise` when there is none. AppShell hides this during a workout, so nothing interrupts a set. */
export function UpdateNotice({ isHidden, otherwise }: { isHidden: boolean; otherwise: ReactNode }) {
  const update = useUpdate();
  if (isHidden) return null;
  return update ? <Notice {...update} /> : otherwise;
}
