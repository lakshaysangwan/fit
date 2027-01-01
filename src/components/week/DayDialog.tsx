import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { hasRoomFor, type Days, type Place } from "@/lib/week";
import { DAY_NAMES, dayText } from "@/lib/weekText";
import { todayEdge } from "./layout";

interface Props {
  open: boolean;
  title: string;
  days: Days;
  /** Where the session is now. Null for one that is not in the week yet. */
  from: Place | null;
  /** Days before this one are over. */
  firstDay: number;
  today: number | null;
  nameOf(routineId: string): string;
  onChoose(day: number): void;
  onClose(): void;
  /** Once the dialog is gone, which is when the focus can go elsewhere. */
  onExited?(): void;
  children?: ReactNode;
}

/** Seven days and what is on them. The way to move a session without dragging. */
export function DayDialog({ open, title, days, from, firstDay, today, nameOf, onChoose, onClose, onExited, children }: Props) {
  const noteFor = (day: number) => {
    if (day < firstDay) return "over";
    return from?.day === day ? "now here" : dayText(days, day, nameOf);
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" disableRestoreFocus={!!onExited} slotProps={{ transition: { onExited } }} aria-labelledby="day-dialog-title">
      <DialogTitle id="day-dialog-title">{title}</DialogTitle>
      <DialogContent sx={{ pb: 1 }}>
        {children}
        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.5 }}>
          {DAY_NAMES.map((name, day) => (
            <li key={name}>
              <ButtonBase
                disabled={day < firstDay || from?.day === day || !hasRoomFor(days, from, day)}
                onClick={() => onChoose(day)}
                aria-current={day === today ? "date" : undefined}
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  columnGap: 2,
                  width: "100%",
                  minHeight: 48,
                  px: 2,
                  py: 0.5,
                  borderRadius: 3,
                  bgcolor: "surface.control",
                  textAlign: "left",
                  "&.Mui-disabled": { bgcolor: "transparent", color: "text.secondary" },
                  ...(day === today && todayEdge),
                }}
              >
                <Typography component="span" sx={{ fontWeight: 600 }}>
                  {name}
                </Typography>
                <Typography component="span" variant="body2" sx={{ color: "text.secondary" }}>
                  {noteFor(day)}
                </Typography>
              </ButtonBase>
            </li>
          ))}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}
