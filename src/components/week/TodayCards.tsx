import DoneIcon from "@mui/icons-material/CheckCircleRounded";
import ChevronIcon from "@mui/icons-material/ChevronRightRounded";
import EditIcon from "@mui/icons-material/EditOutlined";
import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import RestIcon from "@mui/icons-material/SpaOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useMemo } from "react";
import { Link } from "react-router";
import type { Routine, Workout } from "@shared/schemas";
import { Figure } from "@/components/Figure";
import { useIsUpright } from "@/components/ThumbAction";
import { formatTime } from "@/lib/dates";
import { nextTarget } from "@/lib/editing";
import { SUMS, type SumKey } from "@/lib/figures";
import { useNow } from "@/lib/hooks";
import { useRest } from "@/lib/rest";
import { useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import { recordsByWorkout, sessionsFrom, totalsOf } from "@/lib/totals";
import { countDone, formatMeasure, type Saved } from "@/lib/training";
import { formatDuration, formatMinutes } from "@/lib/units";
import type { TodayPlan, Week } from "@/lib/week";
import { nextText } from "@/lib/weekText";
import { rowAction } from "@/theme";
import { ExerciseTable, RoutineExercises } from "./ExerciseTable";
import { HeroCard } from "./HeroCard";
import { WEEK_PATH } from "./layout";

const HALF_MINUTE_MS = 30_000;
export const exerciseCount = (count: number) => `${count} ${count === 1 ? "exercise" : "exercises"}`;

/* ---------- In progress ---------- */

export function ResumeHero({ workout }: { workout: Saved<Workout> }) {
  const { exerciseOf } = useStore();
  const now = useNow(HALF_MINUTE_MS);
  const rest = useRest();
  // AppShell then shows the workout above the navigation, like on every other page, with the rest and the way back in.
  const isBelow = useIsUpright();
  const total = workout.entries.reduce((sum, entry) => sum + entry.sets.length, 0);
  const next = nextTarget(workout, null);
  const nextExercise = workout.entries.find((entry) => entry.id === next?.entryId)?.exerciseId;
  const status = total ? ` · ${countDone(workout)} of ${total} sets done` : "";
  return (
    <HeroCard
      label={`In progress · ${formatMinutes(now - workout.startedAt)}${status}`}
      title={workout.name}
      action={!isBelow && (
        <Button variant="contained" startIcon={<PlayIcon />} component={Link} to="/workout">
          Resume workout
        </Button>
      )}
    >
      {total > 0 && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, px: { xs: 2, sm: 3 }, pb: 2, color: "primary.main" }}>
          <Typography sx={{ flex: "1 1 auto", overflowWrap: "anywhere", fontWeight: 600 }}>
            {nextExercise ? `Next: ${exerciseOf(nextExercise).name}` : "Ready to finish"}
          </Typography>
          {rest && !isBelow && <Typography sx={{ typography: "numeralS" }}>{rest.isOver ? "Rest is over" : `Rest ${formatDuration(rest.leftS)}`}</Typography>}
        </Box>
      )}
      <ExerciseTable entries={workout.entries} />
    </HeroCard>
  );
}

/* ---------- To do ---------- */

interface RoutineProps {
  routine: Saved<Routine>;
  label: string;
  secondary?: boolean;
}

export function RoutineHero({ routine, label, secondary }: RoutineProps) {
  const { active } = useStore();
  const { startRoutine } = useStartWorkout();
  const count = routine.items.length;
  const edit = { to: `/routines/${routine.id}`, state: { from: "/" } };
  return (
    <HeroCard
      label={`${label} · ${exerciseCount(count)}`}
      title={routine.name}
      isMain={!secondary}
      edit={count > 0 && (
        <IconButton component={Link} {...edit} aria-label={`Edit ${routine.name}`} sx={{ color: "text.secondary", my: -0.75 }}>
          <EditIcon fontSize="small" />
        </IconButton>
      )}
      action={!count ? (
        <Button variant="contained" component={Link} {...edit}>Add exercises</Button>
      ) : !active && (
        <Button variant="contained" color={secondary ? "tonal" : "primary"} startIcon={<PlayIcon />} onClick={() => void startRoutine(routine)}>
          Start {routine.name}
        </Button>
      )}
    >
      {count > 0 && <RoutineExercises routine={routine} />}
    </HeroCard>
  );
}

/* ---------- Done ---------- */

/** A session of today that is done, once another one has taken the main place. */
export function DoneRow({ workout }: { workout: Saved<Workout> }) {
  return (
    <Card>
      <ButtonBase component={Link} to={`/history/${workout.id}`} sx={{ ...rowAction, display: "flex", justifyContent: "flex-start", gap: 1.5, width: "100%", minHeight: 56, textAlign: "left" }}>
        <DoneIcon color="primary" />
        <Typography component="span" sx={{ flex: 1, minWidth: 0, fontWeight: 600, overflowWrap: "anywhere" }}>
          {workout.name}
        </Typography>
        <Typography component="span" variant="body2" sx={{ color: "text.secondary" }}>
          Done · {formatMinutes(workout.finishedAt! - workout.startedAt)}
        </Typography>
        <ChevronIcon sx={{ color: "text.secondary" }} />
      </ButtonBase>
    </Card>
  );
}

const FIGURES: readonly SumKey[] = ["lifted", "distance", "trained", "sets"];
const MAX_FIGURES = 3;

/** The figures that say something about what was done, at most three. A run on its own is not counted in sets. */
function figuresOf(totals: ReturnType<typeof totalsOf>): SumKey[] {
  const isRunOnly = totals.distanceM > 0 && totals.reps === 0;
  return FIGURES.filter((key) => SUMS[key].of(totals) > 0 && !(key === "sets" && isRunOnly)).slice(0, MAX_FIGURES);
}

/** Calm on purpose: nothing here asks for anything more today. */
export function DoneCard({ workouts, week, next, nameOf }: { workouts: Saved<Workout>[]; week: Week; next: TodayPlan["next"]; nameOf(id: string): string }) {
  const { finished, exerciseOf, settings } = useStore();
  const all = useMemo(() => recordsByWorkout(sessionsFrom(finished, exerciseOf)), [finished, exerciseOf]);
  const totals = totalsOf(sessionsFrom(workouts, exerciseOf));
  const records = workouts.flatMap((w) => all.get(w.id) ?? []);
  return (
    <Card component="section" aria-label="Done for today" sx={{ pt: 3 }}>
      <Box sx={{ px: 3, display: "grid", gap: 2 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <DoneIcon color="primary" sx={{ fontSize: 32 }} />
          <Typography variant="h1" component="h2">
            Done for today
          </Typography>
        </Box>
        <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 4, rowGap: 1.5 }}>
          {figuresOf(totals).map((key) => (
            <Figure key={key} label={key === "lifted" ? "Lifted" : SUMS[key].label} value={SUMS[key].format(SUMS[key].of(totals), settings)} />
          ))}
        </Box>
        {records.length > 0 && (
          <Box component="ul" aria-label="New records" sx={{ display: "flex", flexWrap: "wrap", gap: 1, listStyle: "none", m: 0, p: 0 }}>
            {records.map(({ exerciseId, measure, value }) => (
              <Chip
                key={exerciseId + measure}
                component="li"
                icon={<TrophyIcon color="inherit" />}
                label={`${exerciseOf(exerciseId).name}: ${formatMeasure(value, measure, settings)}`}
                sx={{ height: "auto", minHeight: 32, bgcolor: "record.soft", color: "record.onSoft", "& .MuiChip-label": { whiteSpace: "normal", py: 0.5 } }}
              />
            ))}
          </Box>
        )}
      </Box>
      <Box sx={{ mt: 2, borderTop: 1, borderColor: "divider" }}>
        {workouts.map((workout) => (
          <LinkRow key={workout.id} to={`/history/${workout.id}`} title={workout.name} detail={formatTime(workout.startedAt)} />
        ))}
        {next && <LinkRow to={WEEK_PATH} title={`Next: ${nameOf(next.routineId)}`} detail={nextText(next, week.today)} />}
      </Box>
    </Card>
  );
}

function LinkRow({ to, title, detail }: { to: string; title: string; detail: string }) {
  return (
    <ButtonBase component={Link} to={to} sx={{ ...rowAction, display: "flex", justifyContent: "flex-start", gap: 1, width: "100%", minHeight: 56, pl: 2.5, textAlign: "left" }}>
      <Typography component="span" sx={{ flex: 1, minWidth: 0, fontWeight: 600, overflowWrap: "anywhere" }}>
        {title}
      </Typography>
      <Typography component="span" sx={{ color: "text.secondary" }}>
        {detail}
      </Typography>
      <ChevronIcon sx={{ color: "text.secondary" }} />
    </ButtonBase>
  );
}

/* ---------- Rest ---------- */

interface RestProps {
  week: Week;
  next: TodayPlan["next"];
  nextRoutine: Saved<Routine> | undefined;
}

export function RestCard({ week, next, nextRoutine }: RestProps) {
  const { startRoutine } = useStartWorkout();
  return (
    <Card component="section" aria-label="Rest day" sx={{ p: { xs: 2.5, sm: 3 }, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", flex: "1 1 17rem", gap: 2, minWidth: 0 }}>
        <Box sx={{ display: "grid", placeItems: "center", flexShrink: 0, width: 52, height: 52, borderRadius: 3, bgcolor: "tonal.main", color: "tonal.contrastText" }}>
          <RestIcon sx={{ fontSize: 28 }} />
        </Box>
        <Box sx={{ overflowWrap: "anywhere" }}>
          <Typography variant="h2">Rest day</Typography>
          {next && nextRoutine && (
            <Typography sx={{ color: "text.secondary" }}>
              Next: {nextRoutine.name} {nextText(next, week.today)}.
            </Typography>
          )}
        </Box>
      </Box>
      {next && nextRoutine && nextRoutine.items.length > 0 && (
        <Button variant="contained" color="tonal" onClick={() => void startRoutine(nextRoutine)} sx={{ width: { xs: "100%", sm: "auto" }, overflowWrap: "anywhere" }}>
          {/* A workout only counts for the week it is done in, so next week's session stays where it is. */}
          {next.nextWeek ? `Do ${nextRoutine.name} today as well` : `Do ${nextRoutine.name} today instead`}
        </Button>
      )}
    </Card>
  );
}
