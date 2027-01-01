import CloseIcon from "@mui/icons-material/CloseRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import { useUpdate } from "@/lib/update";
import { WIDE } from "@/theme";

/** Offers a new version when there is one. AppShell hides this during a workout, so nothing interrupts a set. */
export function UpdateNotice({ isHidden }: { isHidden: boolean }) {
  const update = useUpdate();
  if (!update || isHidden) return null;
  const { text, button, href, onClick, dismiss } = update;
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
      <Button {...(href ? { href, target: "_blank", rel: "noopener" } : { onClick })} sx={{ paddingInline: 1 }}>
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
