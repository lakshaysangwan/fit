import MoreIcon from "@mui/icons-material/MoreVertRounded";
import TemplatesIcon from "@mui/icons-material/ViewWeekOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Routine } from "@shared/schemas";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Page } from "@/components/Page";
import { RoutinePicker, RoutineTray } from "@/components/week/AddRoutine";
import { GoalQuestion } from "@/components/week/Goals";
import { OpenSessions } from "@/components/week/CatchUp";
import { DayDialog } from "@/components/week/DayDialog";
import { BUILD_PATH, START_PATH, WEEK_PATH } from "@/components/week/layout";
import { exerciseCount } from "@/components/week/TodayCards";
import { menuButtonId } from "@/components/week/SessionBlock";
import { WeekBoard } from "@/components/week/WeekBoard";
import { useMenu, useSheet } from "@/lib/hooks";
import { backToPlan, followsPlan, stopPlan } from "@/lib/planning";
import { remembered } from "@/lib/remembered";
import { useStore } from "@/lib/store";
import { routineFrom, trainingDays } from "@/lib/templates";
import type { Saved } from "@/lib/training";
import { useWeekEditor, type Scope, type WeekEditor } from "@/lib/useWeekEditor";
import { endOf, hasRoomFor, isDayFull, type AgendaItem } from "@/lib/week";
import { dateOfDay, dayName, weekRange } from "@/lib/weekText";

const SCOPE_PARAM = "scope";
const MAX_WIDTH = 1280;
const pathOf = (scope: Scope) => (scope === "every" ? BUILD_PATH : WEEK_PATH);

export function WeekPage() {
  const [params, setParams] = useSearchParams();
  const editor = useWeekEditor(params.get(SCOPE_PARAM) === "every" ? "every" : "this");
  const { scope, hasPlan, now } = editor;
  const setScope = (next: Scope | null) => next && setParams(next === "every" ? { [SCOPE_PARAM]: next } : {}, { replace: true });
  // The address says that a week is being built by hand, so that it goes on after a trip to the routine editor.
  const view = hasPlan ? "week" : params.get(SCOPE_PARAM) === "every" ? "building" : "setup";
  useTitleFocus(view);
  if (view === "setup") {
    return (
      <Page title="Your week" maxWidth={900}>
        <GoalQuestion title="Plan your week" />
      </Page>
    );
  }
  return (
    <Page
      title="Your week"
      subtitle={scope === "this" ? weekRange(now) : "Repeating schedule"}
      back={view === "building" ? WEEK_PATH : undefined}
      maxWidth={MAX_WIDTH}
      action={
        view === "week" && (
          <Button variant="outlined" startIcon={<TemplatesIcon />} component={Link} to={START_PATH} sx={{ px: 1.5 }}>
            Templates
          </Button>
        )
      }
    >
      {hasPlan && <WeekScope editor={editor} onChange={setScope} />}
      <Typography variant="body2" sx={{ color: "text.secondary", mb: 0.5 }}>
        {explain(editor)}
        <Box component="span" sx={{ display: "none", "@media (pointer: coarse)": { display: "inline" } }}> Hold a workout to drag it to another day.</Box>
      </Typography>
      {scope === "this" && <OpenSessions />}
      <EditableWeek editor={editor} />
      <WeekActions editor={editor} onRemoved={() => setScope("this")} />
    </Page>
  );
}

/** The setup and the empty week share an address, so AppShell does not see a new page when one takes the place of the other. */
function useTitleFocus(view: "week" | "building" | "setup"): void {
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    // The first session turns the empty week into a normal one, and the person goes on where they were.
    const title = view === "week" ? null : document.querySelector<HTMLElement>("main h1");
    if (!title) return;
    title.tabIndex = -1;
    title.focus();
  }, [view]);
}

function WeekScope({ editor: { scope, agenda }, onChange }: { editor: WeekEditor; onChange(value: Scope | null): void }) {
  const training = trainingDays(agenda);
  const rest = agenda.length - training;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={scope}
        onChange={(_, next: Scope | null) => onChange(next)}
        aria-label="Which week to change"
        sx={{
          maxWidth: { sm: 340 },
          p: 0.5,
          borderRadius: 4,
          border: 1,
          borderColor: "divider",
          bgcolor: "background.paper",
          "& .MuiToggleButton-root:not(.Mui-selected)": { bgcolor: "transparent", "&:hover": { bgcolor: "action.hover" } },
        }}
      >
        <ToggleButton value="this">Just this week</ToggleButton>
        <ToggleButton value="every">Every week</ToggleButton>
      </ToggleButtonGroup>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {training} training {training === 1 ? "day" : "days"} · {rest} rest {rest === 1 ? "day" : "days"}
      </Typography>
    </Box>
  );
}

/** Says which week is being changed and what that does to the other one. */
function explain({ scope, hasPlan, week }: WeekEditor): string {
  const hasOwnOrder = !followsPlan(week);
  if (!hasPlan) return "Add a workout to each training day. Leave rest days empty.";
  if (scope === "this") return hasOwnOrder ? "Your changes apply this week only. Your regular plan resumes on Monday." : "Schedule changes here apply to this week only.";
  if (hasOwnOrder) return "Your regular plan repeats from Monday. This week keeps its changes.";
  return "Schedule changes start today and repeat every week.";
}

/** How long a routine that was just made may take to show up in the store. After that, none was made. */
const ARRIVES_WITHIN_MS = 2_000;
/** What a new routine is for, while the person is on the page where it is made. */
const waitingFor = remembered<{ day: number; scope: Scope; known: string[] } | null>("fit.week-new-routine", null);

/** Puts a routine that was made just now on the day it was made for. */
function useReturningRoutine({ scope, add }: WeekEditor): void {
  const { routines } = useStore();
  const waiting = waitingFor.use();
  useEffect(() => {
    if (!waiting || waiting.scope !== scope) return;
    const made = routines.find((r) => !waiting.known.includes(r.id));
    if (!made) {
      const timer = window.setTimeout(() => waitingFor.set(null), ARRIVES_WITHIN_MS);
      return () => window.clearTimeout(timer);
    }
    waitingFor.set(null);
    add(made.id, endOf(waiting.day));
  }, [waiting, scope, routines, add]);
}

function EditableWeek({ editor }: { editor: WeekEditor }) {
  const { scope, days, week, now, agenda, nameOf, titleOf, move, canRepeat, add } = editor;
  const { routines } = useStore();
  const [adding, setAdding] = useState<{ day: number } | { routine: Saved<Routine> } | null>(null);
  const picker = useSheet("add");
  const dayPicker = useSheet("add-on");
  useReturningRoutine(editor);
  const today = scope === "this" ? week.today : null;
  const day = adding && "day" in adding ? adding.day : null;
  const routine = adding && "routine" in adding ? adding.routine : null;
  const askRoutine = (nextDay: number) => {
    setAdding({ day: nextDay });
    picker.show();
  };
  const askDay = (chosen: Saved<Routine>) => {
    setAdding({ routine: chosen });
    dayPicker.show();
  };
  const detailOf = ({ routineId }: AgendaItem) => exerciseCount(routines.find((r) => r.id === routineId)?.items.length ?? 0);
  return (
    <>
      <WeekBoard
        agenda={agenda}
        days={days}
        today={today}
        dateOf={scope === "this" ? (d) => dateOfDay(d, now) : undefined}
        titleOf={titleOf}
        nameOf={nameOf}
        detailOf={detailOf}
        menuFor={(item, onMove) => <SessionMenu item={item} onMove={onMove} editor={editor} title={titleOf(item)} onAdd={askRoutine} />}
        editFrom={pathOf(scope)}
        canRepeat={canRepeat}
        onMove={move}
        onAdd={askRoutine}
        onAddRoutine={add}
      >
        <RoutineTray onChoose={askDay} />
      </WeekBoard>
      <RoutinePicker
        open={picker.open && day !== null}
        day={day ?? 0}
        days={days}
        from={pathOf(scope)}
        onPick={(r) => {
          picker.hide();
          add(r.id, endOf(day!));
        }}
        onPickReady={(template) => {
          picker.hide();
          const made = routineFrom(template, routines.length);
          add(made.id, endOf(day!), made);
        }}
        onNew={() => waitingFor.set({ day: day!, scope, known: routines.map((r) => r.id) })}
        onClose={picker.hide}
      />
      <DayDialog
        open={dayPicker.open && routine !== null}
        title={`Add ${routine?.name} to`}
        days={days}
        routineId={routine?.id ?? ""}
        from={null}
        firstDay={today ?? 0}
        today={today}
        nameOf={nameOf}
        onChoose={(chosen) => {
          dayPicker.hide();
          add(routine!.id, endOf(chosen));
        }}
        onClose={dayPicker.hide}
      />
    </>
  );
}

function SessionMenu({ item, editor, title, onMove, onAdd }: { item: AgendaItem; editor: WeekEditor; title: string; onMove(): void; onAdd(day: number): void }) {
  const { scope, days, move, remove } = editor;
  const place = item.place!;
  const menu = useMenu(`session-${item.key}`);
  const act = (action: () => void) => () => {
    menu.hide();
    action();
  };
  return (
    <>
      <IconButton id={menuButtonId(place)} aria-label={`More for ${title} on ${dayName(place.day)}`} aria-haspopup="menu" onClick={menu.show}>
        <MoreIcon />
      </IconButton>
      <Menu anchorEl={menu.anchor} open={menu.open} onClose={menu.hide}>
        <MenuItem onClick={act(onMove)}>Move to another day</MenuItem>
        <MenuItem component={Link} to={`/routines/${item.routineId}`} state={{ from: pathOf(scope) }} replace>
          Edit {title}
        </MenuItem>
        {place.index > 0 && <MenuItem onClick={act(() => move(place, { day: place.day, index: 0 }, false))}>Do it first</MenuItem>}
        {item.status !== "missed" && hasRoomFor(days, null, place.day) && <MenuItem onClick={act(() => onAdd(place.day))}>Add another on {dayName(place.day)}</MenuItem>}
        {isDayFull(days, place.day) && <MenuItem disabled>{dayName(place.day)} is full</MenuItem>}
        <MenuItem onClick={act(() => remove(place))}>{scope === "every" ? "Remove from every week" : "Leave out this week"}</MenuItem>
      </Menu>
    </>
  );
}

function WeekActions({ editor, onRemoved }: { editor: WeekEditor; onRemoved(): void }) {
  const { hasPlan, sources, week, now, savePlan } = editor;
  const question = useSheet("clear-week");
  // Closing the question is a step back in the history, so the address can only change after that.
  const isCleared = useRef(false);
  useEffect(() => {
    if (!isCleared.current || question.open) return;
    isCleared.current = false;
    onRemoved();
  }, [question.open, onRemoved]);
  const clear = () => {
    isCleared.current = true;
    question.hide();
    void savePlan(stopPlan(sources, now), "Your week is cleared. Your routines are still here");
  };
  return (
    <>
      {hasPlan && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
          {!followsPlan(week) && <Button variant="outlined" onClick={() => void savePlan(backToPlan(sources, now), "This week is your normal week again")}>Use my normal week now</Button>}
          <Button variant="outlined" color="error" onClick={question.show}>Clear my week</Button>
        </Box>
      )}
      <ConfirmDialog
        open={question.open && hasPlan}
        title="Clear my week?"
        text="This empties every day, now and for the coming weeks. Your routines stay."
        confirm="Clear my week"
        cancel="Keep it"
        onConfirm={clear}
        onCancel={question.hide}
      />
    </>
  );
}
