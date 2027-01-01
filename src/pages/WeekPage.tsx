import MoreIcon from "@mui/icons-material/MoreVertRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Routine } from "@shared/schemas";
import { Page } from "@/components/Page";
import { RoutinePicker, RoutineTray } from "@/components/week/AddRoutine";
import { OpenSessions } from "@/components/week/CatchUp";
import { DayDialog } from "@/components/week/DayDialog";
import { START_PATH, switchOnPage, WEEK_PATH } from "@/components/week/layout";
import { exerciseCount } from "@/components/week/TodayCards";
import { WeekBoard } from "@/components/week/WeekBoard";
import { useMenu, useSheet } from "@/lib/hooks";
import { backToPlan, followsPlan, stopPlan } from "@/lib/planning";
import { remembered } from "@/lib/remembered";
import { useStore } from "@/lib/store";
import { routineFrom } from "@/lib/templates";
import type { Saved } from "@/lib/training";
import { useWeekEditor, type Scope, type WeekEditor } from "@/lib/useWeekEditor";
import { endOf, hasRoomFor, isDayFull, type AgendaItem } from "@/lib/week";
import { dateOfDay, dayName, weekRange } from "@/lib/weekText";

const SCOPE_PARAM = "scope";
const MAX_WIDTH = 1280;
const pathOf = (scope: Scope) => (scope === "every" ? `${WEEK_PATH}?${SCOPE_PARAM}=every` : WEEK_PATH);

export function WeekPage() {
  const [params, setParams] = useSearchParams();
  const editor = useWeekEditor(params.get(SCOPE_PARAM) === "every" ? "every" : "this");
  const { scope, hasPlan, now } = editor;
  const setScope = (next: Scope | null) => next && setParams(next === "every" ? { [SCOPE_PARAM]: next } : {}, { replace: true });
  return (
    <Page
      title="Your week"
      subtitle={scope === "this" ? weekRange(now) : undefined}
      back="/"
      maxWidth={MAX_WIDTH}
      action={
        <Button variant="contained" color="tonal" component={Link} to="/" replace>
          Done
        </Button>
      }
    >
      {hasPlan && (
        <ToggleButtonGroup exclusive fullWidth value={scope} onChange={(_, next: Scope | null) => setScope(next)} aria-label="Which week to change" sx={{ maxWidth: 480, ...switchOnPage }}>
          <ToggleButton value="this">Just this week</ToggleButton>
          <ToggleButton value="every">Every week</ToggleButton>
        </ToggleButtonGroup>
      )}
      <Typography sx={{ color: "text.secondary", minHeight: "3em" }}>{explain(editor)}</Typography>
      <EditableWeek editor={editor} />
      <WeekActions editor={editor} />
    </Page>
  );
}

/** Says which week is being changed and what that does to the other one. */
function explain({ scope, hasPlan, week }: WeekEditor): string {
  const hasOwnOrder = !followsPlan(week);
  if (!hasPlan) return "Choose what to do on each day. A day without anything is a rest day, and the week repeats.";
  if (scope === "this") return hasOwnOrder ? "This week has its own order. Your normal week comes back on Monday." : "Changes here are only for this week. Next week is your normal week again.";
  if (hasOwnOrder) return "This is your normal week. Changes start on Monday, because this week has an order of its own.";
  return "This is your normal week. Changes start today and repeat every week.";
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
        menuFor={(item) => <SessionMenu item={item} editor={editor} title={titleOf(item)} onAdd={askRoutine} />}
        canRepeat={canRepeat}
        onMove={move}
        onAdd={askRoutine}
        onAddRoutine={add}
      >
        <RoutineTray onChoose={askDay} />
      </WeekBoard>
      <RoutinePicker
        open={picker.open && day !== null}
        title={`Add to ${dayName(day ?? 0)}`}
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

function SessionMenu({ item, editor, title, onAdd }: { item: AgendaItem; editor: WeekEditor; title: string; onAdd(day: number): void }) {
  const { scope, days, move, remove } = editor;
  const place = item.place!;
  const menu = useMenu(`session-${item.key}`);
  const act = (action: () => void) => () => {
    menu.hide();
    action();
  };
  return (
    <>
      <IconButton aria-label={`More for ${title} on ${dayName(place.day)}`} aria-haspopup="menu" onClick={menu.show} sx={{ width: 40 }}>
        <MoreIcon />
      </IconButton>
      <Menu anchorEl={menu.anchor} open={menu.open} onClose={menu.hide}>
        <MenuItem component={Link} to={`/routines/${item.routineId}`} state={{ from: pathOf(scope) }} replace>
          Edit {title}
        </MenuItem>
        {place.index > 0 && <MenuItem onClick={act(() => move(place, { day: place.day, index: 0 }, false))}>Do it first</MenuItem>}
        {hasRoomFor(days, null, place.day) && <MenuItem onClick={act(() => onAdd(place.day))}>Add another on {dayName(place.day)}</MenuItem>}
        {isDayFull(days, place.day) && <MenuItem disabled>{dayName(place.day)} is full</MenuItem>}
        <MenuItem onClick={act(() => remove(place))}>{scope === "every" ? "Remove from every week" : "Leave out this week"}</MenuItem>
      </Menu>
    </>
  );
}

function WeekActions({ editor }: { editor: WeekEditor }) {
  const { scope, hasPlan, sources, week, now, savePlan } = editor;
  return (
    <>
      {scope === "this" && <OpenSessions inWeek />}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
        <Button variant="outlined" component={Link} to={START_PATH}>
          {hasPlan ? "Choose another ready-made week" : "Start from a ready-made week"}
        </Button>
        {hasPlan && !followsPlan(week) && <Button variant="outlined" onClick={() => void savePlan(backToPlan(sources, now), "This week is your normal week again")}>Use my normal week now</Button>}
        {hasPlan && scope === "every" && <Button variant="outlined" onClick={() => void savePlan(stopPlan(sources, now), "Your week is removed. Your routines are still here")}>Remove my week</Button>}
      </Box>
    </>
  );
}
