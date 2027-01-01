import { useDroppable } from "@dnd-kit/core";
import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSheet } from "@/lib/hooks";
import { endOf, isDayFull, landingPlace, moveSession, type AgendaItem, type Days, type Place } from "@/lib/week";
import { dayName, formatDate, shortDayName } from "@/lib/weekText";
import { DayDialog } from "./DayDialog";
import { COLUMNS, todayEdge } from "./layout";
import { moveButtonId, SessionBlock } from "./SessionBlock";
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
  menuFor?(item: AgendaItem): ReactNode;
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
      <Box
        component="ol"
        sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: "2px", gridTemplateColumns: "minmax(0, 1fr)", borderRadius: 5, overflow: "hidden", [COLUMNS]: { gap: 1, gridTemplateColumns: "repeat(7, minmax(0, 1fr))", overflow: "visible" } }}
      >
        {board.agenda.map((items, day) => (
          <Day key={day} {...board} day={day} items={items} onChooseDay={mover.ask} />
        ))}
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
    document.getElementById(moveButtonId(follow.current.to))?.focus();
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
    if (!follow.current && place) document.getElementById(moveButtonId(place))?.focus();
  };
  return { isOpen: sheet.open && !!place, place, ask, move, close: sheet.hide, gone };
}

function MoveDialog({ mover, days, today, nameOf, canRepeat }: Pick<BoardProps, "days" | "today" | "nameOf" | "canRepeat"> & { mover: ReturnType<typeof useMover> }) {
  const [everyWeek, setEveryWeek] = useState(false);
  const { place } = mover;
  // The name from when the dialog opened: the session is somewhere else while the dialog closes.
  const [name, setName] = useState("");
  const current = place && mover.isOpen ? nameOf(days[place.day]?.[place.index] ?? "") : name;
  if (current !== name) setName(current);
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
    <DayDialog open={mover.isOpen} title={`Move ${name} to`} days={days} from={place} firstDay={today ?? 0} today={today} nameOf={nameOf} onChoose={choose} onClose={mover.close} onExited={gone}>
      {offersRepeat && <FormControlLabel control={<Checkbox checked={everyWeek} onChange={(event) => setEveryWeek(event.target.checked)} />} label="Do this every week" sx={{ minHeight: 48, mb: 0.5 }} />}
    </DayDialog>
  );
}

interface DayProps extends Omit<BoardProps, "agenda" | "onMove" | "canRepeat" | "onAddRoutine" | "children"> {
  day: number;
  items: AgendaItem[];
  onChooseDay(place: Place): void;
}

function Day({ day, items, days, today, dateOf, titleOf, detailOf, menuFor, onChooseDay, onAdd }: DayProps) {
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
        gridTemplateColumns: "3.25rem minmax(0, 1fr)",
        alignItems: "center",
        gap: 1,
        // The + button and the padding. Days without that button are just as high.
        minHeight: 64,
        p: 1,
        borderRadius: 1,
        bgcolor: isTarget ? "tonal.main" : "background.paper",
        ...(isToday && todayEdge),
        [COLUMNS]: { display: "flex", flexDirection: "column", alignItems: "stretch", minHeight: 320, borderRadius: 5 },
      }}
    >
      <Typography component="h2" aria-label={`${dayName(day)}${date ? ` ${formatDate(date)}` : ""}${isToday ? ", today" : ""}`} sx={{ pl: 0.5, lineHeight: 1.2, fontWeight: 600, [COLUMNS]: { p: 1, pb: 0.5 } }}>
        <Box component="span" sx={{ display: "block", fontSize: "0.875rem", color: isToday ? "text.primary" : "text.secondary" }}>
          {shortDayName(day)}
        </Box>
        {date && (
          <Box component="span" sx={{ fontSize: "1.375rem", fontWeight: 700 }}>
            {date.getDate()}
          </Box>
        )}
      </Typography>
      {/* Only with sessions in it: an empty one would take a row of its own and push "Rest" off the middle. */}
      {items.length > 0 && (
        <Box sx={{ display: "grid", gap: 0.5, gridTemplateColumns: "minmax(0, 1fr)" }}>
          {items.map((item) => (
            <SessionBlock key={item.key} item={item} title={titleOf(item)} detail={detailOf?.(item)} canDrop={canDrop} menu={item.place && menuFor?.(item)} onMove={onChooseDay} />
          ))}
        </Box>
      )}
      <DayEnd day={day} isEmpty={!items.length} isFull={isDayFull(days, day)} onAdd={isOver ? undefined : onAdd} />
    </Box>
  );
}

/** Says "Rest" on an empty day, and offers to add something. On a phone a day with sessions has that in its menus. */
function DayEnd({ day, isEmpty, isFull, onAdd }: { day: number; isEmpty: boolean; isFull: boolean; onAdd?(day: number): void }) {
  return (
    <Box sx={{ display: isEmpty ? "flex" : "none", gridColumn: 2, gridRow: 1, alignItems: "center", justifyContent: "space-between", [COLUMNS]: { display: "block", px: isEmpty ? 1 : 0 } }}>
      {isEmpty && <Typography sx={{ color: "text.secondary" }}>Rest</Typography>}
      {isFull && (
        <Typography variant="body2" sx={{ color: "text.secondary", px: 1, py: 1 }}>
          This day is full
        </Typography>
      )}
      {onAdd && !isFull && (
        <>
          <IconButton aria-label={`Add to ${dayName(day)}`} onClick={() => onAdd(day)} sx={{ [COLUMNS]: { display: "none" } }}>
            <AddIcon />
          </IconButton>
          <Button fullWidth color="inherit" startIcon={<AddIcon />} aria-label={`Add to ${dayName(day)}`} onClick={() => onAdd(day)} sx={{ display: "none", color: "text.secondary", px: 1, [COLUMNS]: { display: "flex" } }}>
            Add
          </Button>
        </>
      )}
    </Box>
  );
}
