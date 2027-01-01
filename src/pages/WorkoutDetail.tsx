import ChevronIcon from "@mui/icons-material/ChevronRightRounded";
import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { useId } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import type { Workout, WorkoutEntry } from "@shared/schemas";
import { Page } from "@/components/Page";
import { RedirectIfMissing } from "@/components/RedirectIfMissing";
import { SavedCards } from "@/components/SavedCards";
import { formatDay, formatTime } from "@/lib/dates";
import { formatEffort } from "@/lib/figures";
import { useNotify } from "@/lib/notify";
import { useTraining } from "@/lib/progress";
import { useSaveAsRoutine } from "@/lib/saveRoutine";
import { useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import type { RecordSet } from "@/lib/totals";
import { effortsOf, formatSet, MEASURES, type Saved } from "@/lib/training";
import { formatMinutes } from "@/lib/units";
import { rowAction, TOUCH_TARGET } from "@/theme";

export function WorkoutDetail() {
  const { id } = useParams();
  const { finished } = useStore();
  const workout = finished.find((w) => w.id === id);
  return workout ? <Detail workout={workout} /> : <RedirectIfMissing isIt={(w) => w.id === id && w.finishedAt !== null} to="/history" />;
}

function Detail({ workout }: { workout: Saved<Workout> }) {
  const { records } = useTraining();
  const { state } = useLocation() as { state: { justFinished?: boolean } | null };
  const order = workout.entries.map((entry) => entry.exerciseId);
  const broken = (records.get(workout.id) ?? []).toSorted((a, b) => order.indexOf(a.exerciseId) - order.indexOf(b.exerciseId));
  const isJustFinished = !!state?.justFinished;
  return (
    <Page
      title={workout.name}
      subtitle={`${formatDay(workout.startedAt)}, ${formatTime(workout.startedAt)} · ${formatMinutes(workout.finishedAt! - workout.startedAt)}`}
      back={isJustFinished ? "/" : "/history"}
      // At the top, so that correcting a mistake does not start with scrolling past every exercise.
      action={
        <Button component={Link} to={`/history/${workout.id}/edit`}>
          Edit
        </Button>
      }
    >
      {isJustFinished && <SavedCards workout={workout} records={broken} />}
      {workout.notes && <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{workout.notes}</Typography>}
      <Box sx={{ display: "grid", gap: 1.5, alignItems: "start", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 20rem), 1fr))" }}>
        {workout.entries.map((entry) => (
          // Right after finishing, the gold cards above already say it.
          <EntrySummary key={entry.id} workout={workout} entry={entry} records={isJustFinished ? [] : broken.filter((record) => record.exerciseId === entry.exerciseId)} />
        ))}
      </Box>
      <Actions workout={workout} />
    </Page>
  );
}

/** Grows with larger text instead of cutting it off. */
const recordChip = { height: "auto", minHeight: 24, bgcolor: "record.soft", color: "record.onSoft", "& .MuiChip-icon": { color: "inherit" }, "& .MuiChip-label": { py: 0.25, whiteSpace: "normal" } };

/** One exercise with the sets that were done. */
function EntrySummary({ workout, entry, records }: { workout: Workout; entry: WorkoutEntry; records: RecordSet[] }) {
  const { exerciseOf, settings } = useStore();
  const { name, metric } = exerciseOf(entry.exerciseId);
  const sets = entry.sets.filter((set) => set.doneAt !== null);
  const [whole, ...others] = effortsOf([{ ...workout, entries: [entry] }], entry.exerciseId, metric);
  const isInParts = sets.length > 1 && whole && !others.length;
  return (
    <Card>
      <ButtonBase component={Link} to={`/progress/${entry.exerciseId}`} sx={{ ...rowAction, width: "100%", minHeight: TOUCH_TARGET, gap: 1, justifyContent: "space-between", textAlign: "left", color: "text.primary" }}>
        <Typography variant="h3" component="h2">
          {name}
        </Typography>
        <ChevronIcon sx={{ color: "text.secondary" }} />
      </ButtonBase>
      <Box sx={{ px: 2, pb: 2 }}>
        {records.length > 0 && (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mb: 1 }}>
            {records.map(({ measure }) => (
              <Chip key={measure} size="small" icon={<TrophyIcon />} label={`Record: ${MEASURES[measure].label.toLowerCase()}`} sx={recordChip} />
            ))}
          </Box>
        )}
        {isInParts && <Typography sx={{ mb: 0.5, fontWeight: 600 }}>{formatEffort(whole, metric, settings)}</Typography>}
        <Box component="ol" sx={{ display: "grid", gap: 0.5, m: 0, p: 0, listStyle: "none" }}>
          {sets.map((set, i) => (
            <Box key={i} component="li" sx={{ display: "flex", alignItems: "baseline", gap: 2 }}>
              {sets.length > 1 && (
                <Typography variant="body2" component="span" sx={{ minWidth: "1rem", color: "text.secondary" }}>
                  {i + 1}
                </Typography>
              )}
              <Typography variant={isInParts ? "body1" : "numeralS"} component="span">
                {isInParts || metric !== "distance_duration" ? formatSet(set, metric, settings) : formatEffort(set, metric, settings)}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Card>
  );
}

function Actions({ workout }: { workout: Saved<Workout> }) {
  const { active, routines, change } = useStore();
  const { start } = useStartWorkout();
  const saveAsRoutine = useSaveAsRoutine();
  const notify = useNotify();
  const navigate = useNavigate();
  const reason = useId();
  const plan = workout.entries.map(({ exerciseId, sets }) => ({ exerciseId, sets: sets.length }));
  const hasRoutine = routines.some((routine) => routine.id === workout.routineId);

  const save = async () => {
    await saveAsRoutine(workout);
    notify(`${workout.name} saved to your routines`);
  };
  const remove = async () => {
    const { id, ...data } = workout;
    await navigate("/history", { replace: true });
    await change("workout", id, () => null);
    notify("Workout deleted", () => void change("workout", id, () => data));
  };

  return (
    <Box sx={{ display: "grid", gap: 1, mt: 1.5 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Button variant="contained" color="tonal" disabled={!!active} aria-describedby={active ? reason : undefined} onClick={() => void start(workout.name, plan, workout.routineId)}>
          Do it again
        </Button>
        <Button color="error" onClick={() => void remove()}>
          Delete
        </Button>
      </Box>
      {!hasRoutine && (
        <Button onClick={() => void save()} sx={{ justifySelf: "start" }}>
          Save as routine
        </Button>
      )}
      {active && (
        <Typography id={reason} variant="body2" sx={{ color: "text.secondary" }}>
          To do it again, finish your current workout first.
        </Typography>
      )}
    </Box>
  );
}
