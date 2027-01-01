import DoneIcon from "@mui/icons-material/CheckCircleRounded";
import ChevronIcon from "@mui/icons-material/ChevronRightRounded";
import TrophyIcon from "@mui/icons-material/EmojiEventsRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { useMemo } from "react";
import { Link } from "react-router";
import type { Routine, Workout } from "@shared/schemas";
import { Figure } from "@/components/Figure";
import { formatTime } from "@/lib/dates";
import { nextTarget } from "@/lib/editing";
import { SUMS, type SumKey } from "@/lib/figures";
import { useNow } from "@/lib/hooks";
import { useRest } from "@/lib/rest";
import { useLastTimeText, useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import { recordsByWorkout, sessionsFrom, totalsOf } from "@/lib/totals";
import { countDone, formatMeasure, type Saved } from "@/lib/training";
import { formatDuration, formatMinutes } from "@/lib/units";
import type { TodayPlan, Week } from "@/lib/week";
import { nextText } from "@/lib/weekText";
import { HeroButton, HeroCard } from "./HeroCard";
import { WEEK_PATH } from "./layout";

const HALF_MINUTE_MS = 30_000;
/** Enough to know what is coming without pushing the button off the screen. */
const EXERCISES_SHOWN = 4;

export const exerciseCount = (count: number) => `${count} ${count === 1 ? "exercise" : "exercises"}`;

/* ---------- In progress ---------- */

export function ResumeHero({ workout }: { workout: Saved<Workout> }) {
  const { exerciseOf } = useStore();
  const now = useNow(HALF_MINUTE_MS);
  const rest = useRest();
  const total = workout.entries.reduce((sum, entry) => sum + entry.sets.length, 0);
  const next = nextTarget(workout, null);
  const nextExercise = workout.entries.find((entry) => entry.id === next?.entryId)?.exerciseId;
  return (
    <HeroCard eyebrow={`In progress · ${formatMinutes(now - workout.startedAt)}`} title={workout.name}>
      {/* The rest has its place from the start, so that nothing moves when it begins or ends. */}
      <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
        <Figure label="Sets done" value={`${countDone(workout)} of ${total}`} quiet="hero.secondary" />
        {rest && <Figure label={rest.isOver ? "Rest is over" : "Rest"} value={formatDuration(rest.leftS)} quiet="hero.secondary" />}
      </Box>
      <Typography sx={{ color: "hero.secondary" }}>{nextExercise ? `Next: ${exerciseOf(nextExercise).name}` : "All sets done"}</Typography>
      <HeroButton startIcon={<PlayIcon />} component={Link} to="/workout">
        Resume workout
      </HeroButton>
    </HeroCard>
  );
}

/* ---------- To do ---------- */

/** What the routine holds, with last time's numbers, or the number of sets when there was no last time. */
function ExerciseLines({ routine }: { routine: Saved<Routine> }) {
  const { exerciseOf } = useStore();
  const lastTimeText = useLastTimeText();
  const more = routine.items.length - EXERCISES_SHOWN;
  return (
    <Box component="ul" sx={{ display: "grid", gap: 0.75, listStyle: "none", m: 0, p: 0 }}>
      {routine.items.slice(0, EXERCISES_SHOWN).map(({ id, exerciseId, sets }) => {
        const last = lastTimeText(exerciseId, routine.id);
        return (
          <Box key={id} component="li" sx={{ display: "flex", flexWrap: "wrap", columnGap: 2 }}>
            <Box component="span" sx={{ flex: "1 1 6rem", minWidth: 0 }}>
              {exerciseOf(exerciseId).name}
            </Box>
            <Box component="span" sx={{ ml: "auto", textAlign: "right", fontWeight: last ? 600 : 400, color: last ? "inherit" : "hero.secondary" }}>
              {last ?? `${sets} ${sets === 1 ? "set" : "sets"}`}
            </Box>
          </Box>
        );
      })}
      {more > 0 && (
        <Box component="li" sx={{ color: "hero.secondary" }}>
          and {more} more
        </Box>
      )}
    </Box>
  );
}

/** The routine to do now. One without exercises offers to add some, as starting it would lead to an empty workout. */
export function RoutineHero({ routine, eyebrow }: { routine: Saved<Routine>; eyebrow: string }) {
  const { startRoutine } = useStartWorkout();
  if (!routine.items.length)
    return (
      <HeroCard eyebrow={eyebrow} title={routine.name}>
        <Typography sx={{ color: "hero.secondary" }}>This routine has no exercises yet.</Typography>
        <HeroButton component={Link} to={`/routines/${routine.id}`} state={{ from: "/" }}>
          Add exercises
        </HeroButton>
      </HeroCard>
    );
  return (
    <HeroCard eyebrow={eyebrow} title={routine.name}>
      <ExerciseLines routine={routine} />
      <HeroButton startIcon={<PlayIcon />} onClick={() => void startRoutine(routine)}>
        Start {routine.name}
      </HeroButton>
    </HeroCard>
  );
}

/** Another session of today. Without a start button while a workout is running. */
export function LaterRow({ routine, canStart }: { routine: Saved<Routine>; canStart: boolean }) {
  const { startRoutine } = useStartWorkout();
  return (
    <Card sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, minHeight: 72, px: 2, py: 1.5 }}>
      <Box sx={{ flex: 1, minWidth: "min(10rem, 100%)" }}>
        <Typography variant="h2" component="h3" sx={{ overflowWrap: "anywhere" }}>
          {routine.name}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Also today · {exerciseCount(routine.items.length)}
        </Typography>
      </Box>
      {canStart && routine.items.length > 0 && (
        <Button variant="contained" color="tonal" onClick={() => void startRoutine(routine)} aria-label={`Start ${routine.name}`}>
          Start
        </Button>
      )}
    </Card>
  );
}

/* ---------- Done ---------- */

/** A session of today that is done, once another one has taken the main place. */
export function DoneRow({ workout }: { workout: Saved<Workout> }) {
  return (
    <Card>
      <ButtonBase component={Link} to={`/history/${workout.id}`} sx={{ display: "flex", justifyContent: "flex-start", gap: 1.5, width: "100%", minHeight: 56, px: 2, py: 1, borderRadius: 5, textAlign: "left" }}>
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
    <ButtonBase component={Link} to={to} sx={{ display: "flex", justifyContent: "flex-start", gap: 1, width: "100%", minHeight: 56, pl: 3, pr: 2, py: 1, textAlign: "left", "&.Mui-focusVisible": { outlineOffset: -3 } }}>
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
  /** False while sessions of earlier days are still open, as those come first. */
  canStart: boolean;
}

export function RestCard({ week, next, nextRoutine, canStart }: RestProps) {
  const { startRoutine } = useStartWorkout();
  return (
    <Card component="section" aria-label="Rest day" sx={{ p: 3, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
      <Box sx={{ flex: 1, minWidth: "min(14rem, 100%)" }}>
        <Typography variant="h1" component="h2">
          Rest day
        </Typography>
        {next && nextRoutine && (
          <Typography sx={{ color: "text.secondary" }}>
            Next: {nextRoutine.name} {nextText(next, week.today)}.
          </Typography>
        )}
      </Box>
      {canStart && next && nextRoutine && nextRoutine.items.length > 0 && (
        <Button variant="contained" color="tonal" onClick={() => void startRoutine(nextRoutine)}>
          {/* A workout only counts for the week it is done in, so next week's session stays where it is. */}
          {next.nextWeek ? `Do ${nextRoutine.name} today as well` : `Do ${nextRoutine.name} today instead`}
        </Button>
      )}
    </Card>
  );
}
