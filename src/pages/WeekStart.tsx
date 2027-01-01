import ChevronIcon from "@mui/icons-material/ChevronRightRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { Page, Section } from "@/components/Page";
import { GoalQuestion } from "@/components/week/Goals";
import { START_PATH, switchOnPage, WEEK_PATH } from "@/components/week/layout";
import { WeekBoard } from "@/components/week/WeekBoard";
import { WeekStrip } from "@/components/week/WeekStrip";
import { useNotify } from "@/lib/notify";
import { applyEdits, startPlan } from "@/lib/planning";
import { runsOnTreadmill } from "@/lib/start";
import { useStore } from "@/lib/store";
import { GOALS, hasRuns, onTreadmill, ownVersion, trainingDays, WEEK_CHOICES, weekFrom, type WeekChoice, type WeekTemplate } from "@/lib/templates";
import { useSavePlan, useWeek } from "@/lib/useWeek";
import { agendaOfPlan, landingPlace, moveSession, readWeek, todayOf, type Place, type WeekSources } from "@/lib/week";
import { listNames, movedText, nextText } from "@/lib/weekText";
import { WIDE } from "@/theme";

const MAX_WIDTH = 1280;

/* ---------- Choosing ---------- */

export function WeekStart() {
  const [params] = useSearchParams();
  const { hasPlan } = useWeek();
  const goal = GOALS.find((g) => g.id === params.get("goal"));
  // Without a week the Week tab itself asks this.
  if (!hasPlan && !goal) return <Navigate to={WEEK_PATH} replace />;
  return (
    <Page title={goal ? goal.name : "Make your week"} back={goal && hasPlan ? START_PATH : WEEK_PATH} maxWidth={goal ? MAX_WIDTH : 900}>
      {hasPlan && !goal && <Typography sx={{ color: "text.secondary" }}>Another week replaces the one you have. All your routines stay.</Typography>}
      {goal ? <Choices choices={WEEK_CHOICES.filter((choice) => choice.goal === goal.id)} /> : <GoalQuestion />}
    </Page>
  );
}

function Choices({ choices }: { choices: WeekChoice[] }) {
  return (
    <>
      <Typography variant="h2">How often do you want to train?</Typography>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", [WIDE]: "repeat(3, minmax(0, 1fr))" } }}>
        {choices.map((choice) => (
          <ChoiceCard key={choice.id} choice={choice} />
        ))}
      </Box>
    </>
  );
}

function ChoiceCard({ choice }: { choice: WeekChoice }) {
  const counts = choice.weeks.map((week) => trainingDays(week.days)).join(" or ");
  return (
    <Card component="li">
      <CardActionArea component={Link} to={`${START_PATH}/${choice.id}`} sx={{ display: "flex", alignItems: "center", gap: 1, height: "100%", p: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0, alignSelf: "flex-start", display: "grid", gap: 1.5 }}>
          <Box>
            <Typography variant="h2" component="h3">
              {counts} days a week
            </Typography>
            <Typography sx={{ fontWeight: 600 }}>{choice.name}</Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {choice.suits}. {choice.place}, {choice.time} each.
            </Typography>
          </Box>
          {choice.weeks.map((week) => (
            <WeekStrip key={week.name} days={week.days} />
          ))}
          <Box>
            {choice.weeks[0]!.routines.map(({ name, trains }) => (
              <Typography key={name} variant="body2">
                <strong>{name}:</strong> {trains.charAt(0).toLowerCase() + trains.slice(1)}
              </Typography>
            ))}
          </Box>
        </Box>
        <ChevronIcon sx={{ color: "text.secondary" }} />
      </CardActionArea>
    </Card>
  );
}

/* ---------- Looking at one ---------- */

export function WeekPreview() {
  const { id } = useParams();
  const choice = WEEK_CHOICES.find((c) => c.id === id);
  return choice ? <Preview key={choice.id} choice={choice} /> : <Navigate to={START_PATH} replace />;
}

function Preview({ choice }: { choice: WeekChoice }) {
  const { finished } = useStore();
  const [index, setIndex] = useState(0);
  const [isIndoors, setIsIndoors] = useState(() => runsOnTreadmill(finished));
  const week = choice.weeks[index]!;
  const canRunIndoors = hasRuns(week);
  const template = isIndoors ? { ...week, routines: week.routines.map(onTreadmill) } : week;
  return (
    <Page title={choice.name} subtitle={`${trainingDays(week.days)} days a week, ${choice.time} each`} back={`${START_PATH}?goal=${choice.goal}`} maxWidth={MAX_WIDTH}>
      <Typography>{week.about}</Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, "&:empty": { display: "none" } }}>
        {choice.weeks.length > 1 && <Switch label="Days a week" options={choice.weeks.map((w) => `${trainingDays(w.days)} days`)} value={index} onChange={setIndex} />}
        {canRunIndoors && <Switch label="Where you run" options={["Outdoors", "Treadmill"]} value={isIndoors ? 1 : 0} onChange={(i) => setIsIndoors(i === 1)} />}
      </Box>
      <DraftWeek key={`${index}-${isIndoors}`} template={template} />
    </Page>
  );
}

function Switch({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange(index: number): void }) {
  return (
    <ToggleButtonGroup exclusive value={value} onChange={(_, next: number | null) => next !== null && onChange(next)} aria-label={label} sx={switchOnPage}>
      {options.map((option, i) => (
        <ToggleButton key={option} value={i} sx={{ px: 2.5 }}>
          {option}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** What the first days will look like: "You start with Legs on Friday." */
function firstText(after: WeekSources, now: number): string {
  const week = readWeek(after, now);
  const { todo, next } = todayOf(week);
  const nameOf = (id: string) => after.routines.find((r) => r.id === id)?.name ?? "";
  if (todo[0]) return `You start today with ${nameOf(todo[0].routineId)}.`;
  return next ? `You start with ${nameOf(next.routineId)} ${nextText(next, week.today)}.` : "";
}

/** The week before it is saved. Its days can be changed already; its exercises can be changed afterwards. */
function DraftWeek({ template }: { template: WeekTemplate }) {
  const { exerciseOf } = useStore();
  const { sources, now, hasPlan } = useWeek();
  const savePlan = useSavePlan();
  const notify = useNotify();
  const navigate = useNavigate();
  const [draft] = useState(() => weekFrom(template, sources.routines.length, sources.routines));
  const [days, setDays] = useState(draft.plan.days);
  const routines = [...sources.routines, ...draft.routines];
  const nameOf = (id: string) => routines.find((r) => r.id === id)?.name ?? "";
  const own = template.routines.filter(({ name }) => ownVersion(name, sources.routines)).map(({ name }) => name);
  /** Each workout once, however often it is in the week. */
  const planned = [...new Set(draft.plan.days.flat())].flatMap((id) => routines.find((r) => r.id === id) ?? []);
  const change = startPlan(sources, days, draft.routines, now);
  const after = applyEdits(sources, change.edits);
  const startsToday = todayOf(readWeek(after, now)).todo.length > 0;

  const move = (from: Place, to: Place) => {
    const next = moveSession(days, from, to);
    setDays(next);
    notify(movedText(next, landingPlace(days, from, to), nameOf), () => setDays(days), { onlyHere: true });
  };
  const use = async () => {
    await savePlan(change, "Your week is set");
    // Today when there is something to do there, and otherwise the week that was just made.
    await navigate(startsToday ? "/" : WEEK_PATH, { replace: true });
  };
  return (
    <>
      <Section title={planned.length === 1 ? "The workout" : "The workouts"}>
        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0, 1fr)", [WIDE]: "repeat(3, minmax(0, 1fr))" } }}>
          {planned.map(({ id, name, items }) => (
            <Card key={id} component="li" sx={{ p: 2 }}>
              <Typography variant="h3">{name}</Typography>
              {!own.includes(name) && <Typography>{template.routines.find((routine) => routine.name === name)?.trains}</Typography>}
              <Typography variant="body2" sx={{ mt: 0.5, color: "text.secondary" }}>
                {items.map((item) => exerciseOf(item.exerciseId).name).join(", ")}
              </Typography>
            </Card>
          ))}
        </Box>
      </Section>
      <Section title="Your days">
        <WeekBoard agenda={agendaOfPlan(days)} days={days} today={null} titleOf={(item) => nameOf(item.routineId ?? "")} nameOf={nameOf} onMove={move} />
      </Section>
      {own.length > 0 && <Typography sx={{ color: "text.secondary" }}>{listNames(own)} {own.length === 1 ? "is the routine" : "are the routines"} you already have, with your own changes.</Typography>}
      {hasPlan && <Typography sx={{ color: "text.secondary" }}>This replaces your week from today on. All your routines stay, also the ones this week does not use.</Typography>}
      <Box sx={{ position: "sticky", bottom: 0, zIndex: 1, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 3, rowGap: 1, py: 1.5, mb: -4, bgcolor: "background.default" }}>
        <Typography>{firstText(after, now)}</Typography>
        <Button size="large" variant="contained" onClick={() => void use()} sx={{ width: { xs: "100%", [WIDE]: "auto" } }}>
          Use this week
        </Button>
      </Box>
    </>
  );
}
