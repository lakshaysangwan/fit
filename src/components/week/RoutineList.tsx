import AddIcon from "@mui/icons-material/AddRounded";
import RunIcon from "@mui/icons-material/DirectionsRunRounded";
import ExpandIcon from "@mui/icons-material/ExpandMoreRounded";
import WorkoutIcon from "@mui/icons-material/FitnessCenterRounded";
import MoreIcon from "@mui/icons-material/MoreVertRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { useId, useState } from "react";
import { Link } from "react-router";
import type { Routine } from "@shared/schemas";
import { Group } from "@/components/Group";
import { formatAgo } from "@/lib/dates";
import { useMenu } from "@/lib/hooks";
import { useNotify } from "@/lib/notify";
import { useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import type { Saved } from "@/lib/training";
import { rowAction } from "@/theme";
import { exerciseCount } from "./TodayCards";

const FROM_TODAY = { from: "/" };

interface ListProps {
  /** Routines that already have a place higher up. */
  skip: string[];
  /** What the big card above already starts. */
  without?: "run" | "empty";
}

/** Routines to start outside the plan, and the ways to start without one. */
export function RoutineList({ skip, without }: ListProps) {
  const { routines, active } = useStore();
  const { startEmpty, startRun } = useStartWorkout();
  const others = routines.filter((r) => !skip.includes(r.id));
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  return (
    <Box component="section" aria-label="More workouts" sx={{ display: "grid", gap: 1, gridTemplateColumns: "minmax(0, 1fr)" }}>
      {others.length > 0 && (
        <>
          <ButtonBase
            aria-expanded={expanded}
            aria-controls={listId}
            sx={{ ...rowAction, minHeight: 52, gap: 1, justifyContent: "flex-start", textAlign: "left", fontWeight: 600 }}
            onClick={() => setExpanded(!expanded)}
          >
            {skip.length ? "Other routines" : "Your routines"}
            <Typography component="span" aria-hidden variant="body2" sx={{ ml: "auto", color: "text.secondary", fontWeight: 600 }}>{others.length}</Typography>
            <ExpandIcon sx={{ color: "text.secondary", transform: expanded ? "rotate(180deg)" : undefined }} />
          </ButtonBase>
          <div hidden={!expanded} id={listId}>
            <Group>
              {others.map((routine) => (
                <RoutineRow key={routine.id} routine={routine} />
              ))}
            </Group>
          </div>
        </>
      )}
      <Box sx={{
        display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 1,
        "& > .MuiButton-root": {
          flex: { xs: "1 1 5rem", sm: "0 1 auto" }, flexDirection: { xs: "column", sm: "row" },
          justifyContent: { xs: "flex-start", sm: "center" }, px: { xs: 0.5, sm: 2 }, py: 1, gap: 0.75, color: "text.primary",
          // Plainly buttons, but quieter than the filled one that starts the day.
          border: 1, borderColor: "surface.outlineStrong", bgcolor: "background.paper", "& svg": { color: "primary.main" },
          fontSize: { xs: "0.8125rem", sm: "0.9375rem" }, lineHeight: 1.3,
        },
      }}>
        {!active && without !== "empty" && (
          <Button aria-label="Start an empty workout" onClick={() => void startEmpty()}>
            <WorkoutIcon fontSize="small" /> Empty workout
          </Button>
        )}
        {!active && without !== "run" && (
          <Button onClick={() => void startRun()}>
            <RunIcon fontSize="small" /> Log a run
          </Button>
        )}
        <Button component={Link} to="/routines/new" state={FROM_TODAY}>
          <AddIcon fontSize="small" /> New routine
        </Button>
      </Box>
    </Box>
  );
}

/** Tapping the row starts the routine. While another workout is running it says so instead of looking broken. */
function RoutineRow({ routine }: { routine: Saved<Routine> }) {
  const { active, finished } = useStore();
  const { startRoutine } = useStartWorkout();
  const notify = useNotify();
  const canStart = !active && routine.items.length > 0;
  const lastAt = finished.find((w) => w.routineId === routine.id)?.startedAt;
  const tap = () => {
    if (active) notify(`Finish ${active.name} first. It is still in progress.`);
    else if (!canStart) notify(`${routine.name} has no exercises yet. Add some from its menu.`);
    else void startRoutine(routine);
  };
  return (
    <Box component="li" sx={{ display: "flex", alignItems: "center", pr: 0.5 }}>
      <ButtonBase
        onClick={tap}
        aria-disabled={canStart ? undefined : true}
        aria-label={`Start ${routine.name}`}
        sx={{ ...rowAction, flex: 1, minWidth: 0, minHeight: 72, justifyContent: "flex-start", gap: 2, textAlign: "left" }}
      >
        <Box sx={{ flexShrink: 0, display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: "50%", ...(canStart ? { bgcolor: "tonal.main", color: "tonal.contrastText" } : { bgcolor: "surface.control", color: "text.secondary" }) }}>
          <PlayIcon />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h3" component="p" sx={{ overflowWrap: "anywhere" }}>
            {routine.name}
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {lastAt ? `Last done ${formatAgo(lastAt)}` : exerciseCount(routine.items.length)}
          </Typography>
        </Box>
      </ButtonBase>
      <RoutineMenu routine={routine} />
    </Box>
  );
}

function RoutineMenu({ routine }: { routine: Saved<Routine> }) {
  const { change } = useStore();
  const notify = useNotify();
  const menu = useMenu(`routine-${routine.id}`);
  const remove = () => {
    const { id, ...data } = routine;
    menu.hide();
    void change("routine", id, () => null);
    notify(`${routine.name} deleted`, () => void change("routine", id, () => data));
  };
  return (
    <>
      <IconButton aria-label={`More for ${routine.name}`} aria-haspopup="menu" onClick={menu.show}>
        <MoreIcon />
      </IconButton>
      <Menu anchorEl={menu.anchor} open={menu.open} onClose={menu.hide}>
        {/* Replaces the menu's own step in the history, so that going back does not open it again. */}
        <MenuItem component={Link} to={`/routines/${routine.id}`} state={FROM_TODAY} replace>
          Edit
        </MenuItem>
        <MenuItem onClick={remove} sx={{ color: "error.main" }}>
          Delete
        </MenuItem>
      </Menu>
    </>
  );
}
