import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";

interface Props {
  failed: boolean;
  onRetry(): void;
}

/** Shown while this device has not seen the account's data yet, because an empty app would look like lost workouts. */
export function FirstDownload({ failed, onRetry }: Props) {
  return (
    <Box component="main" sx={{ minHeight: "100dvh", display: "grid", placeContent: "center", justifyItems: "center", gap: 3, p: 3, textAlign: "center" }}>
      {!failed && <CircularProgress aria-hidden />}
      <Typography role="status" sx={{ maxWidth: 320, fontSize: "1.125rem" }}>
        {failed ? "Could not load your workouts. Check your connection." : "Loading your workouts…"}
      </Typography>
      {failed && (
        <Button variant="contained" size="large" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Box>
  );
}
