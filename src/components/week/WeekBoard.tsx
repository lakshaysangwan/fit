import { useDroppable } from "@dnd-kit/core";
import AddIcon from "@mui/icons-material/AddRounded";
import RestIcon from "@mui/icons-material/NightsStayOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSheet } from "@/lib/hooks";
import { endOf, isDayFull, landingPlace, moveSession, type AgendaItem, type Days, type Place } from "@/lib/week";
import { dayName, formatDate, shortDayName } from "@/lib/weekText";
import { DayDialog } from "./DayDialog";
import { COLUMNS } from "./layout";
import { focusSession, SessionBlock } from "./SessionBlock";
import { dayId, useDropState, WeekDnd } from "./WeekDnd";

interface BoardProps {
  /** What to show on each day. */
  agenda: AgendaItem[][];
  /** The days that the places in `agenda` point into. */
  days: Days;
  /** Null in a week that repeats, which has no today. */
  today: number | null;
  /** The date of each day, for a single week. */
  dateOf?(day: number): Date;
  titleOf(item: AgendaItem): string;
  nameOf(routineId: string): string;
  detailOf?(item: AgendaItem): string;
  /** `onMove` asks for the day to move the session to. */
  menuFor?(item: AgendaItem, onMove: () => void): ReactNode;
  /** The page to return to after editing a routine. Absent in a template preview. */
  editFrom?: string;
  /** Whether "do this every week" makes sense for this session. */
  canRepeat?(place: Place): boolean;
  onMove(from: Place, to: Place, everyWeek: boolean): void;
  /** Opens the list of routines for a day. */
  onAdd?(day: number): void;
  /** A routine from outside the week was dropped on a day. */
  onAddRoutine?(routineId: string, to: Place): void;
  /** Shown under the week. Routines in it can be dragged into the week. */
  children?: ReactNode;
}

/** A week that can be changed: seven rows on a phone, seven columns on a wide screen. */
export function WeekBoard({ children, onMove, onAddRoutine, canRepeat, ...board }: BoardProps) {
  const { days, nameOf } = board;
  const mover = useMover(days, onMove);
  return (
    <WeekDnd days={days} nameOf={nameOf} onDrop={({ from, routineId }, to) => (from ? mover.move(from, to) : onAddRoutine?.(routineId, to))}>
      <Box sx={{ containerType: "inline-size", containerName: "week" }}>
        <Box
          component="ol"
          aria-label="Weekly schedule"
          sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 0.75, gridTemplateColumns: "minmax(0, 1fr)", [COLUMNS]: { gap: 1, gridTemplateColumns: "repeat(7, minmax(0, 1fr))" } }}
        >
          {board.agenda.map((items, day) => (
            <Day key={day} {...board} day={day} items={items} onChooseDay={mover.ask} />
          ))}
        </Box>
      </Box>
      {children}
      <MoveDialog mover={mover} {...board} canRepeat={canRepeat} />
    </WeekDnd>
  );
}

/** Moving a session, by drag or by dialog, and keeping the focus on it afterwards. */
function useMover(days: Days, onMove: BoardProps["onMove"]) {
  const sheet = useSheet("move");
  const [place, setPlace] = useState<Place | null>(null);
  const [isGone, setIsGone] = useState(true);
  const follow = useRef<{ to: Place; before: string } | null>(null);
  // By content: a sync can hand over the same days as a new object before the move itself arrives.
  const order = JSON.stringify(days);
  // After a reload the address still has the dialog, but not for which session.
  const isLost = sheet.open && !place;
  const { hide } = sheet;
  useEffect(() => {
    if (isLost) hide();
  }, [isLost, hide]);
  // The session shows up on its new day a moment after the change, and the dialog takes a moment to go.
  useEffect(() => {
    if (!follow.current || !isGone || follow.current.before === order) return;
    focusSession(follow.current.to);
    follow.current = null;
  }, [order, isGone]);
  const ask = (next: Place) => {
    setPlace(next);
    setIsGone(false);
    sheet.show();
  };
  const move = (from: Place, to: Place, everyWeek = false) => {
    // Also covers two of the same routine changing places.
    if (JSON.stringify(moveSession(days, from, to)) === order) return;
    follow.current = { to: landingPlace(days, from, to), before: order };
    onMove(from, to, everyWeek);
  };
  /** Back to where the dialog was opened from, unless the session went somewhere else. */
  const gone = () => {
    setIsGone(true);
    if (!follow.current && place) focusSession(place);
  };
  return { isOpen: sheet.open && !!place, place, ask, move, close: sheet.hide, gone };
}

function MoveDialog({ mover, days, today, nameOf, canRepeat }: Pick<BoardProps, "days" | "today" | "nameOf" | "canRepeat"> & { mover: ReturnType<typeof useMover> }) {
  const [everyWeek, setEveryWeek] = useState(false);
  const { place } = mover;
  // The routine from when the dialog opened: the session is somewhere else while the dialog closes.
  const [routineId, setRoutineId] = useState("");
  const currentId = place && mover.isOpen ? (days[place.day]?.[place.index] ?? "") : routineId;
  if (currentId !== routineId) setRoutineId(currentId);
  const offersRepeat = !!place && !!canRepeat?.(place);
  const choose = (day: number) => {
    mover.close();
    if (place) mover.move(place, endOf(day), everyWeek && offersRepeat);
  };
  const gone = () => {
    setEveryWeek(false);
    mover.gone();
  };
  return (
    <DayDialog open={mover.isOpen} title={`Move ${nameOf(routineId)} to`} days={days} routineId={routineId} from={place} firstDay={today ?? 0} today={today} nameOf={nameOf} onChoose={choose} onClose={mover.close} onExited={gone}>
      {offersRepeat && <FormControlLabel control={<Checkbox checked={everyWeek} onChange={(event) => setEveryWeek(event.target.checked)} />} label="Do this every week" sx={{ minHeight: 48, mb: 0.5 }} />}
    </DayDialog>
  );
}

interface DayProps extends Omit<BoardProps, "agenda" | "onMove" | "canRepeat" | "onAddRoutine" | "children"> {
  day: number;
  items: AgendaItem[];
  onChooseDay(place: Place): void;
}

function Day({ day, items, days, today, dateOf, titleOf, detailOf, menuFor, editFrom, onChooseDay, onAdd }: DayProps) {
  const isToday = day === today;
  const isOver = today !== null && day < today;
  const { canDrop, isOver: isTarget } = useDropState(days, day, today ?? 0);
  const { setNodeRef } = useDroppable({ id: dayId(day), data: { to: endOf(day) }, disabled: !canDrop });
  const date = dateOf?.(day);
  return (
    <Box
      component="li"
      ref={setNodeRef}
      aria-current={isToday ? "date" : undefined}
      sx={{
        display: "grid",
        gridTemplateColumns: "3rem minmax(0, 1fr)",
        alignItems: "center",
        gap: 0.75,
        minHeight: 62,
        p: 0.75,
        borderRadius: 4,
        border: 1,
        borderColor: isToday || isTarget ? "primary.main" : "divider",
        bgcolor: isTarget ? "tonal.main" : "background.paper",
        [COLUMNS]: { display: "flex", flexDirection: "column", alignItems: "stretch", gap: 1, p: 1, minHeight: onAdd ? 244 : 160 },
      }}
    >
      <Typography
        component="h2"
        aria-label={`${dayName(day)}${date ? ` ${formatDate(date)}` : ""}${isToday ? ", today" : ""}`}
        sx={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 48,
          gap: 0.25,
          borderRadius: 2.5,
          lineHeight: 1.2,
          bgcolor: isToday ? "primary.main" : "transparent",
          color: isToday ? "primary.contrastText" : "text.secondary",
          [COLUMNS]: { flexDirection: "row", gap: 1, minHeight: 42 },
        }}
      >
        <Box component="span" sx={{ fontWeight: 600, fontSize: "0.8125rem", [COLUMNS]: { fontSize: "0.9375rem" } }}>
          {isToday ? "Today" : shortDayName(day)}
        </Box>
        {date && (
          <Box component="span" sx={{ fontSize: "1.1875rem", fontWeight: 700, color: isToday ? "inherit" : "text.primary" }}>
            {date.getDate()}
          </Box>
        )}
      </Typography>
      {items.length > 0 && (
        <Box sx={{ display: "grid", gap: 0.5, gridTemplateColumns: "minmax(0, 1fr)" }}>
          {items.map((item) => (
            <SessionBlock key={item.key} item={item} title={titleOf(item)} detail={detailOf?.(item)} canDrop={canDrop} editFrom={editFrom} menu={item.place && menuFor?.(item, () => onChooseDay(item.place!))} onMove={onChooseDay} />
          ))}
        </Box>
      )}
      <DayEnd day={day} isEmpty={!items.length} hasMenu={items.some((item) => item.place)} isFull={isDayFull(days, day)} onAdd={isOver ? undefined : onAdd} />
    </Box>
  );
}

/** Says "Rest" on an empty day, and offers to add something. On a phone a day with sessions has that in its menus. */
function DayEnd({ day, isEmpty, hasMenu, isFull, onAdd }: { day: number; isEmpty: boolean; hasMenu: boolean; isFull: boolean; onAdd?(day: number): void }) {
  if (!isEmpty && !onAdd) return null;
  return (
    <Box
      sx={{
        gridColumn: 2,
        display: hasMenu ? "none" : "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        [COLUMNS]: { display: "flex", flexDirection: "column", alignItems: "stretch", flex: 1 },
      }}
    >
      {isEmpty && (
        <Typography variant="body2" sx={{ flex: 1, display: "flex", alignItems: "center", gap: 1, color: "text.secondary", pl: 1, [COLUMNS]: { pl: 0, flexDirection: "column", justifyContent: "center" } }}>
          <RestIcon sx={{ fontSize: 18, [COLUMNS]: { fontSize: 24 } }} />
          Rest
        </Typography>
      )}
      {isFull && <Typography variant="body2" sx={{ color: "text.secondary", p: 1 }}>This day is full</Typography>}
      {onAdd && !isFull && (
        <Button startIcon={<AddIcon />} aria-label={`Add to ${dayName(day)}`} onClick={() => onAdd(day)} sx={{ px: 1.5, [COLUMNS]: { border: "1px dashed", borderColor: "divider", borderRadius: 2.5 } }}>
          Add
        </Button>
      )}
    </Box>
  );
}
