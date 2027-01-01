import CloseIcon from "@mui/icons-material/CloseRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Routine } from "@shared/schemas";
import { Group } from "@/components/Group";
import { InstallCard } from "@/components/InstallCard";
import { Page, Section } from "@/components/Page";
import { SyncStatus } from "@/components/SyncStatus";
import { OpenSessions, wasAskedToday } from "@/components/week/CatchUp";
import { GoalQuestion } from "@/components/week/Goals";
import { HeroButton, HeroCard } from "@/components/week/HeroCard";
import { START_PATH, WEEK_PATH } from "@/components/week/layout";
import { RoutineList } from "@/components/week/RoutineList";
import { DoneCard, DoneRow, exerciseCount, LaterRow, RestCard, ResumeHero, RoutineHero } from "@/components/week/TodayCards";
import { WeekList, WeekStrip } from "@/components/week/WeekOverview";
import { WorkoutRow } from "@/components/WorkoutRow";
import { formatAgo, formatFullDay } from "@/lib/dates";
import { useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import { isRun } from "@/lib/totals";
import { nextRoutine, type Saved } from "@/lib/training";
import { useWeek } from "@/lib/useWeek";
import { todayOf, workoutsToday } from "@/lib/week";
import { WIDE } from "@/theme";

const RECENT = 3;
const MAX_WIDTH = 1600;
const GAP = 3;

const isFound = <T,>(item: T | undefined): item is T => item !== undefined;

export function Today() {
  const { active, routines, finished } = useStore();
  const { now, hasPlan } = useWeek();
  const isNew = !active && !hasPlan && !routines.length && !finished.length;
  return (
    <Page title="Today" subtitle={formatFullDay(now)} action={<SyncStatus />} maxWidth={MAX_WIDTH}>
      {isNew ? (
        <>
          <GoalQuestion />
          <InstallCard />
        </>
      ) : (
        <Columns main={hasPlan ? <PlannedDay /> : <UnplannedDay />} />
      )}
    </Page>
  );
}

const column = { display: "flex", flexDirection: "column", gap: 1.5, minWidth: 0 } as const;

/** One column on a phone, two on a laptop, three on a monitor, where the second column comes apart. */
function Columns({ main }: { main: ReactNode }) {
  return (
    <Box
      sx={{
        display: "grid",
        gap: GAP,
        alignItems: "start",
        gridTemplateColumns: { xs: "minmax(0, 1fr)", [WIDE]: "minmax(0, 7fr) minmax(0, 5fr)", xl: "minmax(0, 6fr) minmax(0, 5fr) minmax(0, 4fr)" },
      }}
    >
      <Box sx={column}>
        <Box sx={{ display: { [WIDE]: "none" } }}>
          <WeekStrip />
        </Box>
        {main}
      </Box>
      <Box sx={{ ...column, gap: GAP, display: { xs: "flex", xl: "contents" } }}>
        <Box sx={{ display: { xs: "none", [WIDE]: "block" } }}>
          <WeekList />
        </Box>
        <Box sx={column}>
          <Recent />
          <InstallCard />
        </Box>
      </Box>
    </Box>
  );
}

/** The day according to the week. The card that matters most is always the first big one. */
function PlannedDay() {
  const { active, routines, finished } = useStore();
  const { now, week, nameOf } = useWeek();
  const { state, todo, next } = todayOf(week);
  const isAsking = week.sessions.some((s) => s.status === "missed") && !wasAskedToday(now);
  const routineOf = (id: string) => routines.find((r) => r.id === id);
  const done = workoutsToday(week).map((id) => finished.find((w) => w.id === id)).filter(isFound);
  // The running workout is one of today's sessions when it has the same routine.
  const running = todo.findIndex((s) => s.routineId === active?.routineId);
  const sessions = todo.filter((_, i) => i !== running).map((s) => routineOf(s.routineId)).filter(isFound);
  const [first, ...later] = active ? [undefined, ...sessions] : sessions;
  const rest = <RestCard week={week} next={next} nextRoutine={next ? routineOf(next.routineId) : undefined} canStart={!isAsking} />;
  return (
    <>
      {(active ?? first) && done.map((workout) => <DoneRow key={workout.id} workout={workout} />)}
      {active && <ResumeHero workout={active} />}
      {first && <RoutineHero routine={first} eyebrow={`Planned for today · ${exerciseCount(first.items.length)}`} />}
      {later.filter(isFound).map((routine, i) => (
        <LaterRow key={`${routine.id}-${i}`} routine={routine} canStart={!active} />
      ))}
      {!active && state === "done" && <DoneCard workouts={done} week={week} next={next} nameOf={nameOf} />}
      {/* Not during a workout: that is no time for questions. */}
      {!active && <OpenSessions />}
      {!active && state === "rest" && rest}
      <RoutineList skip={[...todo.map((s) => s.routineId), ...(active?.routineId ? [active.routineId] : [])]} />
    </>
  );
}

/** Without a week: the routine done longest ago, so Push, Pull and Legs still take turns. */
function UnplannedDay() {
  const { active, routines, finished } = useStore();
  const next = active ? null : nextRoutine(routines, finished);
  const wasRun = !!finished[0]?.entries[0] && isRun(finished[0].entries[0]);
  const main = active ? <ResumeHero workout={active} /> : next ? <NextHero routine={next.routine} lastAt={next.lastAt} /> : <LogHero wasRun={wasRun} />;
  return (
    <>
      {main}
      {!active && <WeekOffer />}
      <RoutineList skip={[active?.routineId, next?.routine.id].filter((id) => typeof id === "string")} without={next ? undefined : wasRun ? "run" : "empty"} />
    </>
  );
}

const NextHero = ({ routine, lastAt }: { routine: Saved<Routine>; lastAt: number | null }) => (
  <RoutineHero routine={routine} eyebrow={lastAt ? `Up next · last done ${formatAgo(lastAt)}` : `Up next · ${exerciseCount(routine.items.length)}`} />
);

/** For someone without routines: the same kind of workout as last time. */
function LogHero({ wasRun }: { wasRun: boolean }) {
  const { finished } = useStore();
  const { startEmpty, startRun } = useStartWorkout();
  const last = finished[0];
  return (
    <HeroCard eyebrow={last ? `Last workout ${formatAgo(last.startedAt)}` : "Ready when you are"} title={wasRun ? "Run" : "Workout"}>
      <HeroButton startIcon={<PlayIcon />} onClick={() => void (wasRun ? startRun() : startEmpty())}>
        {wasRun ? "Log a run" : "Start an empty workout"}
      </HeroButton>
    </HeroCard>
  );
}

const OFFER_KEY = "fit.week-offer-dismissed";

function WeekOffer() {
  const { routines } = useStore();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(OFFER_KEY) !== null);
  if (dismissed) return null;
  const dismiss = () => {
    localStorage.setItem(OFFER_KEY, "1");
    setDismissed(true);
  };
  return (
    <Card component="section" aria-label="Plan your week" sx={{ p: 2, pr: 0.5, display: "flex", alignItems: "flex-start" }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="h3" component="h2">
          Plan your week
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", mb: 1.5 }}>
          Choose your training days, and Today shows what to do.
        </Typography>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {routines.length > 0 && (
            <Button variant="contained" color="tonal" component={Link} to={WEEK_PATH}>
              Use my routines
            </Button>
          )}
          <Button variant={routines.length ? "outlined" : "contained"} color={routines.length ? "primary" : "tonal"} component={Link} to={START_PATH}>
            See ready-made weeks
          </Button>
        </Box>
      </Box>
      <IconButton aria-label="Not now" onClick={dismiss}>
        <CloseIcon />
      </IconButton>
    </Card>
  );
}

function Recent() {
  const { finished } = useStore();
  if (!finished.length) return null;
  return (
    <Section title="Recent workouts">
      <Group>
        {finished.slice(0, RECENT).map((workout) => (
          <WorkoutRow key={workout.id} workout={workout} />
        ))}
      </Group>
    </Section>
  );
}
