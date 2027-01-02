import CalendarIcon from "@mui/icons-material/CalendarMonthRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import Button from "@mui/material/Button";
import { Link } from "react-router";
import { Page } from "@/components/Page";
import { SyncStatus } from "@/components/SyncStatus";
import { FirstWorkout, PlanYourWeek } from "@/components/week/Goals";
import { HeroCard } from "@/components/week/HeroCard";
import { WEEK_PATH } from "@/components/week/layout";
import { RoutineList } from "@/components/week/RoutineList";
import { DoneCard, DoneRow, RestCard, ResumeHero, RoutineHero } from "@/components/week/TodayCards";
import { formatAgo, formatFullDay } from "@/lib/dates";
import { useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import { isRun } from "@/lib/totals";
import { nextRoutine } from "@/lib/training";
import { useWeek } from "@/lib/useWeek";
import { todayOf, workoutsToday } from "@/lib/week";

export function Today() {
  const { active, routines, finished } = useStore();
  const { now, hasPlan, week, nameOf } = useWeek();
  const isNew = !active && !hasPlan && !routines.length && !finished.length;
  const { state, todo, next } = todayOf(week);
  const done = workoutsToday(week).map((id) => finished.find((w) => w.id === id)).filter((w) => w !== undefined);
  const routineOf = (id: string) => routines.find((r) => r.id === id);
  // An active workout takes the place of one matching session, even if the same routine is planned twice.
  const running = todo.findIndex((s) => s.routineId === active?.routineId);
  const sessions = todo.filter((_, i) => i !== running).map((s) => routineOf(s.routineId)).filter((r) => r !== undefined);
  const suggested = !hasPlan && !active && state === "rest" ? nextRoutine(routines, finished) : null;
  const freeDay = !isNew && !active && state === "rest" && !hasPlan && !suggested;
  const wasRun = !!finished[0]?.entries[0] && isRun(finished[0].entries[0]);
  const skip = [...todo.map((s) => s.routineId), active?.routineId, suggested?.routine.id].filter((id) => typeof id === "string");
  return (
    <Page title="Today" subtitle={formatFullDay(now)} action={<SyncStatus />} maxWidth={900}>
      {isNew ? (
        <>
          <FirstWorkout />
          <PlanYourWeek />
        </>
      ) : (
        <>
          {active && <ResumeHero workout={active} />}
          {sessions.map((routine, i) => (
            <RoutineHero key={`${routine.id}-${i}`} routine={routine} label={active || i ? "Also today" : "Planned for today"} secondary={!!active || i > 0} />
          ))}
          {suggested && <RoutineHero routine={suggested.routine} label={suggested.lastAt ? `Last done ${formatAgo(suggested.lastAt)}` : "Up next"} />}
          {freeDay && <QuickStart wasRun={wasRun} />}
          {!active && hasPlan && state === "rest" && <RestCard week={week} next={next} nextRoutine={next ? routineOf(next.routineId) : undefined} />}
          {!active && state === "done" ? (
            <DoneCard workouts={done} week={week} next={next} nameOf={nameOf} />
          ) : (
            done.map((workout) => <DoneRow key={workout.id} workout={workout} />)
          )}
          {!active && week.sessions.some((s) => s.status === "missed") && (
            <Button component={Link} to={WEEK_PATH} startIcon={<CalendarIcon />} sx={{ justifySelf: "start" }}>
              Review missed sessions
            </Button>
          )}
          {!active && !hasPlan && <PlanYourWeek />}
          <RoutineList skip={skip} without={freeDay ? (wasRun ? "run" : "empty") : undefined} />
        </>
      )}
    </Page>
  );
}

/** Without saved routines, offer the kind of workout the person logged last. */
function QuickStart({ wasRun }: { wasRun: boolean }) {
  const { finished } = useStore();
  const { startEmpty, startRun } = useStartWorkout();
  const last = finished[0];
  return (
    <HeroCard
      label={last ? `Last workout ${formatAgo(last.startedAt)}` : "Ready when you are"}
      title={wasRun ? "Run" : "Workout"}
      isMain
      action={
        <Button variant="contained" startIcon={<PlayIcon />} onClick={() => void (wasRun ? startRun() : startEmpty())}>
          {wasRun ? "Log a run" : "Start an empty workout"}
        </Button>
      }
    />
  );
}
