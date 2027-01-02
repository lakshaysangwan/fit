import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardCode,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDndContext,
  useSensor,
  useSensors,
  type Active,
  type CollisionDetection,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type Over,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import DragIcon from "@mui/icons-material/DragIndicatorRounded";
import Box from "@mui/material/Box";
import type { ReactNode } from "react";
import { canGoTo, isAlreadyOn, type Days, type Place } from "@/lib/week";
import { alreadyOnText, dayName, dayText } from "@/lib/weekText";
import { useReason } from "./Reason";

/** The session that is being dragged. */
export interface Dragged {
  name: string;
  routineId: string;
  from: Place;
}

/** A short hold, so that a swipe that starts on a session still scrolls the page. */
const TOUCH_HOLD = { delay: 250, tolerance: 8 };
/** A few pixels, so that a click stays a click. */
const MOUSE_MOVE = { distance: 6 };
const KEYS = { start: [KeyboardCode.Space, KeyboardCode.Enter], cancel: [KeyboardCode.Esc, KeyboardCode.Tab], end: [KeyboardCode.Space, KeyboardCode.Enter] };
const STEPS: Partial<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

const DAY = "day:";
export const dayId = (day: number) => `${DAY}${day}`;
const isDay = ({ id }: { id: UniqueIdentifier }) => String(id).startsWith(DAY);

const acceptsKeyboard = (target: { id: UniqueIdentifier; data: { current?: { duplicate?: boolean } } }) =>
  isDay(target) && !target.data.current?.duplicate;

const draggedOf = (active: Active) => active.data.current as Dragged;
const placeOf = (over: Over | null) => (over?.data.current as { to: Place } | undefined)?.to;

/** With a pointer, the session under it or else its day. With the keyboard, always a day. */
const findPlace: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter(acceptsKeyboard) });
  const under = pointerWithin(args);
  const session = under.find((hit) => !isDay(hit));
  return session ? [session] : under;
};

/** Arrow keys go from day to day and pass over the days that cannot take the session. */
const stepToDay: KeyboardCoordinateGetter = (event, { context: { active, over, collisionRect, droppableContainers, droppableRects } }) => {
  const step = STEPS[event.code];
  if (!step || !active || !collisionRect) return;
  event.preventDefault();
  const current = placeOf(over)?.day ?? draggedOf(active).from.day;
  const days = droppableContainers.getEnabled().filter(acceptsKeyboard).map((c) => Number(String(c.id).slice(DAY.length)));
  const next = days.filter((day) => (day - current) * step > 0).sort((a, b) => (a - b) * step)[0];
  const rect = next === undefined ? undefined : droppableRects.get(dayId(next));
  if (!rect) return;
  return { x: rect.left + (rect.width - collisionRect.width) / 2, y: rect.top + (rect.height - collisionRect.height) / 2 };
};

/** Whether something is being dragged that this day could take, and whether it is over this day now. */
export function useDropState(days: Days, day: number, firstDay: number): { canDrop: boolean; isOver: boolean; duplicate: boolean } {
  const { active, over } = useDndContext();
  const dragged = active && draggedOf(active);
  const canTake = !dragged || canGoTo(days, dragged.routineId, dragged.from, day);
  const duplicate = !!dragged && day >= firstDay && day !== dragged.from.day && isAlreadyOn(days, dragged.routineId, dragged.from, day);
  return { canDrop: day >= firstDay && canTake, isOver: !!active && placeOf(over)?.day === day, duplicate };
}

interface Props {
  days: Days;
  nameOf(routineId: string): string;
  onDrop(dragged: Dragged, to: Place): void;
  children: ReactNode;
}

/** Dragging sessions between days: by mouse, by touch after a short hold, and by keyboard from the handle. */
export function WeekDnd({ days, nameOf, onDrop, children }: Props) {
  const { tell, popup } = useReason("why-drop");
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: MOUSE_MOVE }),
    useSensor(TouchSensor, { activationConstraint: TOUCH_HOLD }),
    useSensor(KeyboardSensor, { coordinateGetter: stepToDay, keyboardCodes: KEYS, scrollBehavior: "auto" }),
  );
  const lifted = (active: Active) => {
    const { name, from } = draggedOf(active);
    return `${name} is picked up, on ${dayName(from.day)}.`;
  };
  const stays = (active: Active) => {
    const { name, from } = draggedOf(active);
    return `${name} stays on ${dayName(from.day)}.`;
  };
  const end = ({ active, over }: DragEndEvent) => {
    const to = placeOf(over);
    if (!to) return;
    const dragged = draggedOf(active);
    if (over?.data.current?.duplicate) tell(alreadyOnText(dragged.name, to.day, "move"));
    else onDrop(dragged, to);
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={findPlace}
      onDragEnd={end}
      accessibility={{
        screenReaderInstructions: { draggable: "Press Space to pick it up, the arrow keys to choose a day, Space again to put it there, or Escape to leave it." },
        announcements: {
          onDragStart: ({ active }) => lifted(active),
          onDragOver: ({ active, over }) => {
            const to = placeOf(over);
            // Follows right after the start, over the day it is on, and would take the place of that message.
            if (to && to.day === draggedOf(active).from.day) return lifted(active);
            return to && `${dayName(to.day)}, ${dayText(days, to.day, nameOf)}.`;
          },
          // A change is announced by the message that also offers Undo.
          onDragEnd: ({ active, over }) => (placeOf(over) ? undefined : stays(active)),
          onDragCancel: ({ active }) => stays(active),
        },
      }}
    >
      {children}
      {popup}
      <DragOverlay dropAnimation={null}>
        <Lifted />
      </DragOverlay>
    </DndContext>
  );
}

/** What follows the finger or the mouse. */
function Lifted() {
  const { active } = useDndContext();
  if (!active) return null;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minHeight: 56, height: "100%", px: 1, borderRadius: 3, border: "2px solid", borderColor: "primary.main", bgcolor: "surface.sheet", color: "text.primary", boxShadow: 6, fontWeight: 600, cursor: "grabbing" }}>
      <DragIcon sx={{ color: "text.secondary" }} />
      {draggedOf(active).name}
    </Box>
  );
}
