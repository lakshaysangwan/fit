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
import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import type { Routine } from "@shared/schemas";
import { Section } from "@/components/Page";
import { useStore } from "@/lib/store";
import { isAlreadyOn, type Days } from "@/lib/week";
import { alreadyOnText, dayName } from "@/lib/weekText";
import { ownVersion, READY_ROUTINES, type RoutineTemplate } from "@/lib/templates";
import type { Saved } from "@/lib/training";
import { useReason } from "./Reason";
import type { Dragged } from "./WeekDnd";

interface PickerProps {
  open: boolean;
  day: number;
  /** What is on each day already. */
  days: Days;
  /** Where the routine editor leads back to. */
  from: string;
  onPick(routine: Saved<Routine>): void;
  onPickReady(routine: RoutineTemplate): void;
  /** Called on the way to the page where a routine is made. */
  onNew(): void;
  onClose(): void;
}

/** Choosing what to do on a day: an own routine, a ready-made one, or a new one. */
export function RoutinePicker({ open, day, days, from, onPick, onPickReady, onNew, onClose }: PickerProps) {
  const { routines, exerciseOf } = useStore();
  const ready = READY_ROUTINES.filter(({ name }) => !ownVersion(name, routines));
  const { tell, popup } = useReason("why-routine");
  const onDay = routines.filter(({ id }) => isAlreadyOn(days, id, null, day));
  /** A ready-made routine is the same one when a routine of that name is there, also one that was emptied. */
  const isReadyOn = (name: string) => onDay.some((routine) => routine.name.trim().toLowerCase() === name.toLowerCase());
  const taken = (name: string, isOn: boolean) => (isOn ? { note: `Already on ${dayName(day)}`, explain: () => tell(alreadyOnText(name, day, "add")) } : undefined);
  const exercises = (ids: string[]) => ids.map((id) => exerciseOf(id).name).join(", ") || "No exercises yet";
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="routine-picker-title">
      <DialogTitle id="routine-picker-title">Add to {dayName(day)}</DialogTitle>
      <DialogContent sx={{ px: 2 }}>
        {routines.length > 0 && (
          <PickList title="Your routines">
            {routines.map((routine) => (
              <PickRow key={routine.id} name={routine.name} detail={exercises(routine.items.map((i) => i.exerciseId))} taken={taken(routine.name, onDay.includes(routine))} onPick={() => onPick(routine)} />
            ))}
          </PickList>
        )}
        {ready.length > 0 && (
          <PickList title="Ready-made routines">
            {ready.map((routine) => (
              <PickRow key={routine.name} name={routine.name} detail={exercises(routine.items.map(([id]) => id))} taken={taken(routine.name, isReadyOn(routine.name))} onPick={() => onPickReady(routine)} />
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
      {popup}
    </Dialog>
  );
}

/** Each kind of routine in a box of its own, so that nobody takes a ready-made one for theirs. */
function PickList({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <Box component="section" aria-labelledby={id} sx={{ border: 1, borderColor: "surface.outlineStrong", borderRadius: 4, overflow: "hidden", "& + &": { mt: 2 } }}>
      <Typography id={id} component="h3" sx={{ px: 2, py: 1.25, fontWeight: 700, bgcolor: "surface.control", borderBottom: 1, borderColor: "surface.outlineStrong" }}>
        {title}
      </Typography>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, "& > li + li": { borderTop: 1, borderColor: "divider" } }}>
        {children}
      </Box>
    </Box>
  );
}

interface RowProps {
  name: string;
  detail: string;
  /** Set when the day has it already. The row then looks disabled, and a tap says why. */
  taken?: { note: string; explain(): void };
  onPick(): void;
}

function PickRow({ name, detail, taken, onPick }: RowProps) {
  return (
    <li>
      <ListItemButton
        component="button"
        aria-disabled={taken ? true : undefined}
        onClick={taken?.explain ?? onPick}
        sx={{ width: "100%", minHeight: 56, px: 2, border: 0, bgcolor: "transparent", color: taken ? "text.secondary" : "inherit", textAlign: "left" }}
      >
        <ListItemText primary={name} secondary={taken?.note ?? detail} slotProps={{ primary: { sx: { fontWeight: taken ? 400 : 600, overflowWrap: "anywhere" } }, secondary: { noWrap: true } }} />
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
