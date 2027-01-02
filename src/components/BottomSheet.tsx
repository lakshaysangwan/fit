import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { useId, type ReactNode } from "react";
import { WIDE } from "@/theme";

interface Props {
  open: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
}

/** From the bottom of a phone, where the thumb is. In the middle of a wide screen. */
const fromBottom = {
  "& .MuiDialog-container": { alignItems: { xs: "flex-end", [WIDE]: "center" } },
  "& .MuiDialog-paper": { m: { xs: 0, [WIDE]: 4 }, width: "100%", maxHeight: "96dvh", borderRadius: { xs: "28px 28px 0 0", [WIDE]: 7 }, pb: "env(safe-area-inset-bottom)" },
};

/** With little room, above a keyboard, it scrolls. Without `gridAutoRows` a number field would be squeezed flat instead. */
const content = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gridAutoRows: "max-content", gap: 2, pb: 2 };

/** A sheet whose changes count at once, so all it needs is a way out. */
export function BottomSheet({ open, onClose, title, children }: Props) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" aria-labelledby={titleId} sx={fromBottom}>
      <DialogTitle id={titleId} variant="h2" sx={{ pt: 2, pb: 1 }}>
        {title}
      </DialogTitle>
      <DialogContent sx={content}>{children}</DialogContent>
      <Box sx={{ px: 3, pb: 2 }}>
        <Button fullWidth size="large" variant="contained" onClick={onClose}>
          Done
        </Button>
      </Box>
    </Dialog>
  );
}
