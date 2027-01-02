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
import { RoutineBadge } from "@/components/RoutineBadge";
import { useStore } from "@/lib/store";
import { isAlreadyOn, type Days } from "@/lib/week";
import { alreadyOnText, dayName } from "@/lib/weekText";
import { ownVersion, READY_ROUTINES, type RoutineTemplate } from "@/lib/templates";
import type { Saved } from "@/lib/training";
import { useReason } from "./Reason";
import { exerciseCount } from "./TodayCards";

/** Why a routine cannot be chosen: a few words for its row, and a sentence for whoever taps it. */
interface Blocked {
  note: string;
  reason: string;
}

interface PickerProps {
  open: boolean;
  /** For example "Add to Thursday". */
  title: string;
  /** `own` is missing for a ready-made routine. */
  blocked(name: string, own?: Saved<Routine>): Blocked | undefined;
  onPick(routine: Saved<Routine>): void;
  onPickReady(routine: RoutineTemplate): void;
  /** The way to the page where a routine is made. */
  makeNew?: ReactNode;
  onClose(): void;
}

/** Choosing a routine: an own one or a ready-made one. */
export function RoutinePicker({ open, title, blocked, onPick, onPickReady, makeNew, onClose }: PickerProps) {
  const { routines, exerciseOf } = useStore();
  const ready = READY_ROUTINES.filter(({ name }) => !ownVersion(name, routines));
  const { tell, popup } = useReason("why-routine");
  const taken = (why: Blocked | undefined) => why && { note: why.note, explain: () => tell(why.reason) };
  const exercises = (ids: string[]) => [exerciseCount(ids.length), ...(ids.length ? [ids.map((id) => exerciseOf(id).name).join(", ")] : [])].join(" · ");
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="routine-picker-title">
      <DialogTitle id="routine-picker-title">{title}</DialogTitle>
      <DialogContent sx={{ px: 2 }}>
        {routines.length > 0 && (
          <PickList title="Your routines">
            {routines.map((routine) => (
              <PickRow key={routine.id} name={routine.name} detail={exercises(routine.items.map((i) => i.exerciseId))} taken={taken(blocked(routine.name, routine))} onPick={() => onPick(routine)} />
            ))}
          </PickList>
        )}
        {ready.length > 0 && (
          <PickList title="Ready-made routines">
            {ready.map((routine) => (
              <PickRow key={routine.name} name={routine.name} detail={exercises(routine.items.map(([id]) => id))} taken={taken(blocked(routine.name))} onPick={() => onPickReady(routine)} />
            ))}
          </PickList>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 2, justifyContent: makeNew ? "space-between" : "flex-end" }}>
        {makeNew}
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
      {popup}
    </Dialog>
  );
}

interface DayPickerProps extends Pick<PickerProps, "open" | "onPick" | "onPickReady" | "onClose"> {
  day: number;
  /** What is on each day already. */
  days: Days;
  /** Where the routine editor leads back to. */
  from: string;
  /** Called on the way to the page where a routine is made. */
  onNew(): void;
}

/** Choosing what to do on a day. A routine that is there already cannot be chosen again. */
export function DayRoutinePicker({ day, days, from, onNew, ...picker }: DayPickerProps) {
  const { routines } = useStore();
  const onDay = routines.filter(({ id }) => isAlreadyOn(days, id, null, day));
  // A ready-made routine is the same one when a routine of that name is there, also one that was emptied.
  const isOn = (name: string, own?: Saved<Routine>) => (own ? onDay.includes(own) : onDay.some((routine) => routine.name.trim().toLowerCase() === name.toLowerCase()));
  return (
    <RoutinePicker
      {...picker}
      title={`Add to ${dayName(day)}`}
      blocked={(name, own) => (isOn(name, own) ? { note: `Already on ${dayName(day)}`, reason: alreadyOnText(name, day, "add") } : undefined)}
      makeNew={
        // Takes the dialog's place in the history, so that the way back leads to the week itself.
        <Button variant="contained" color="tonal" startIcon={<AddIcon />} component={Link} to="/routines/new" replace state={{ from }} onClick={onNew} sx={{ px: 1.5 }}>
          New routine
        </Button>
      }
    />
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
        sx={{ width: "100%", minHeight: 64, gap: 1.5, px: 2, border: 0, bgcolor: "transparent", color: taken ? "text.secondary" : "inherit", textAlign: "left" }}
      >
        <RoutineBadge quiet={!!taken} />
        <ListItemText primary={name} secondary={taken?.note ?? detail} slotProps={{ primary: { sx: { fontWeight: taken ? 400 : 600, overflowWrap: "anywhere" } }, secondary: { noWrap: true } }} />
      </ListItemButton>
    </li>
  );
}
