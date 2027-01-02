import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import Typography from "@mui/material/Typography";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useSheet } from "@/lib/hooks";

/** For choices that look disabled but can be tapped: a small popup that says why. `name` must be unique on the page. */
export function useReason(name: string): { tell(reason: string): void; popup: ReactNode } {
  const { open, show, hide } = useSheet(name);
  const [reason, setReason] = useState("");
  const textId = useId();
  // After a reload the address still has the popup, but not what it said.
  const isLost = open && !reason;
  useEffect(() => {
    if (isLost) hide();
  }, [isLost, hide]);
  const tell = (next: string) => {
    setReason(next);
    show();
  };
  const popup = (
    <Dialog open={open && !!reason} onClose={hide} maxWidth="xs" aria-labelledby={textId}>
      <DialogContent sx={{ pb: 1 }}>
        <Typography id={textId}>{reason}</Typography>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2 }}>
        <Button autoFocus onClick={hide}>
          OK
        </Button>
      </DialogActions>
    </Dialog>
  );
  return { tell, popup };
}
