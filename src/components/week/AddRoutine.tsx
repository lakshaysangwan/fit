import { useDraggable } from "@dnd-kit/core";
import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { Routine } from "@shared/schemas";
import { Section } from "@/components/Page";
import { useStore } from "@/lib/store";
import { ownVersion, READY_ROUTINES, type RoutineTemplate } from "@/lib/templates";
import type { Saved } from "@/lib/training";
import type { Dragged } from "./WeekDnd";

interface PickerProps {
  open: boolean;
  /** For example "Add to Thursday". */
  title: string;
  /** Where the routine editor leads back to. */
  from: string;
  onPick(routine: Saved<Routine>): void;
  onPickReady(routine: RoutineTemplate): void;
  /** Called on the way to the page where a routine is made. */
  onNew(): void;
  onClose(): void;
}

/** Choosing what to do on a day: an own routine, a ready-made one, or a new one. */
export function RoutinePicker({ open, title, from, onPick, onPickReady, onNew, onClose }: PickerProps) {
  const { routines, exerciseOf } = useStore();
  const ready = READY_ROUTINES.filter(({ name }) => !ownVersion(name, routines));
  const exercises = (ids: string[]) => ids.map((id) => exerciseOf(id).name).join(", ") || "No exercises yet";
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="routine-picker-title">
      <DialogTitle id="routine-picker-title">{title}</DialogTitle>
      <DialogContent sx={{ px: 1.5 }}>
        {routines.length > 0 && (
          <PickList title="Your routines">
            {routines.map((routine) => (
              <PickRow key={routine.id} name={routine.name} detail={exercises(routine.items.map((i) => i.exerciseId))} onPick={() => onPick(routine)} />
            ))}
          </PickList>
        )}
        {ready.length > 0 && (
          <PickList title="Ready-made">
            {ready.map((routine) => (
              <PickRow key={routine.name} name={routine.name} detail={exercises(routine.items.map(([id]) => id))} onPick={() => onPickReady(routine)} />
            ))}
          </PickList>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2, justifyContent: "space-between" }}>
        {/* Takes the dialog's place in the history, so that the way back leads to the week itself. */}
        <Button variant="contained" color="tonal" startIcon={<AddIcon />} component={Link} to="/routines/new" replace state={{ from }} onClick={onNew} sx={{ px: 1.5 }}>
          New routine
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}

function PickList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box component="section" sx={{ "& + &": { mt: 2 } }}>
      <Typography variant="body2" component="h3" sx={{ px: 1.5, fontWeight: 600, color: "text.secondary" }}>
        {title}
      </Typography>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {children}
      </Box>
    </Box>
  );
}

function PickRow({ name, detail, onPick }: { name: string; detail: string; onPick(): void }) {
  return (
    <li>
      <ListItemButton component="button" onClick={onPick} sx={{ width: "100%", px: 1.5, border: 0, bgcolor: "transparent", color: "inherit", textAlign: "left" }}>
        <ListItemText primary={name} secondary={detail} slotProps={{ primary: { sx: { fontWeight: 600, overflowWrap: "anywhere" } }, secondary: { noWrap: true } }} />
      </ListItemButton>
    </li>
  );
}

/** The person's routines, to drag onto a day, or to tap and then choose the day. */
export function RoutineTray({ onChoose }: { onChoose(routine: Saved<Routine>): void }) {
  const { routines } = useStore();
  if (!routines.length) return null;
  return (
    <Section title="Add one of your routines">
      <Box component="ul" sx={{ display: "flex", flexWrap: "wrap", gap: 1, listStyle: "none", m: 0, p: 0 }}>
        {routines.map((routine) => (
          <Box component="li" key={routine.id} sx={{ minWidth: 0 }}>
            <TrayItem routine={routine} onChoose={() => onChoose(routine)} />
          </Box>
        ))}
      </Box>
    </Section>
  );
}

function TrayItem({ routine, onChoose }: { routine: Saved<Routine>; onChoose(): void }) {
  const data: Dragged = { from: null, routineId: routine.id, name: routine.name };
  const { listeners, isDragging, setNodeRef } = useDraggable({ id: `routine:${routine.id}`, data });
  // The keyboard opens the list of days, which is quicker than dragging from so far away.
  const { onKeyDown: _onKeyDown, ...pointerListeners } = listeners ?? {};
  return (
    <Button
      ref={setNodeRef}
      {...pointerListeners}
      startIcon={<AddIcon />}
      onClick={onChoose}
      aria-label={`Add ${routine.name}`}
      variant="outlined"
      sx={{
        bgcolor: "background.paper",
        borderColor: "divider",
        color: "text.primary",
        px: 2,
        textAlign: "left",
        overflowWrap: "anywhere",
        "& .MuiButton-startIcon": { color: "primary.main" },
        "@media (hover: hover)": { "&:hover": { bgcolor: "tonal.light", borderColor: "primary.main" } },
        opacity: isDragging ? 0.4 : 1,
        touchAction: "manipulation",
        WebkitTouchCallout: "none",
        userSelect: "none",
      }}
    >
      {routine.name}
    </Button>
  );
}
