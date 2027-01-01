import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormLabel from "@mui/material/FormLabel";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { Link } from "react-router";
import { DAYS_IN_WEEK } from "@shared/plan";
import { toFields } from "@/lib/dates";
import { useSheet } from "@/lib/hooks";
import { changeThisWeek } from "@/lib/planning";
import { useSavePlan, useWeek } from "@/lib/useWeek";
import { catchUp, isLateIn, isSamePlace, skipMissed, type Days, type Place, type Session, type Week } from "@/lib/week";
import { dayName, noDayLeftText, stillOpenText, tooManyText, wasText, whenText } from "@/lib/weekText";
import { WEEK_PATH } from "./layout";

const ASKED_KEY = "fit.open-sessions-asked";

/** Whether the person already said today that they will choose the days themselves. Asking twice a day would be nagging. */
export const wasAskedToday = (now: number): boolean => localStorage.getItem(ASKED_KEY) === toFields(now).date;

/** Sessions of earlier days that are still open, and what can be done about them. Nothing when there are none. */
export function OpenSessions({ inWeek = false }: { inWeek?: boolean }) {
  const { now, sources, week, nameOf } = useWeek();
  const savePlan = useSavePlan();
  const sheet = useSheet("catch-up");
  const open = week.sessions.filter((s) => s.status === "missed");
  if (!open.length || (!inWeek && wasAskedToday(now))) return null;
  const isOne = open.length === 1;
  const use = (days: Days) => {
    sheet.hide();
    void savePlan(changeThisWeek(sources, days, now), "This week is updated");
  };
  const skip = () => void savePlan(changeThisWeek(sources, skipMissed(week), now), "Skipped for this week");
  return (
    <Card component="section" aria-labelledby="open-sessions" sx={{ p: 2, border: 1, borderColor: "divider" }}>
      <Typography id="open-sessions" variant="h3" component="h2">
        {stillOpenText(open, nameOf)}
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary", mb: 1.5 }}>
        You can still fit {isOne ? "it" : "them"} in this week.
      </Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Button variant="contained" color="tonal" onClick={sheet.show}>
          {isOne ? "Move it" : "Move them"}
        </Button>
        <Button variant="outlined" onClick={skip}>{isOne ? "Skip it" : "Skip them"}</Button>
        {!inWeek && (
          <Button variant="outlined" component={Link} to={WEEK_PATH} onClick={() => localStorage.setItem(ASKED_KEY, toFields(now).date)}>
            Choose {isOne ? "the day" : "days"} myself
          </Button>
        )}
      </Box>
      <Dialog open={sheet.open} onClose={sheet.hide} fullWidth maxWidth="xs" aria-labelledby="catch-up-title">
        <NewOrder week={week} now={now} nameOf={nameOf} onUse={use} onBack={sheet.hide} />
      </Dialog>
    </Card>
  );
}

interface NewOrderProps {
  week: Week;
  now: number;
  nameOf(routineId: string): string;
  onUse(days: Days): void;
  onBack(): void;
}

/** Shows the whole new order before anything is saved. */
function NewOrder({ week: current, now, nameOf, onUse, onBack }: NewOrderProps) {
  // The week as it was when this opened, so that the list stays put while the dialog closes.
  const [week] = useState(current);
  const [isLate] = useState(() => isLateIn(week, now));
  const [startsToday, setStartsToday] = useState(!isLate);
  const [chosen, setChosen] = useState<Place[] | null>(null);
  const from = week.today + (startsToday ? 0 : 1);
  const tooMany = catchUp(week, { from }).leftovers;
  const leaveOut = chosen ?? tooMany;
  const { days, moves, leftovers } = catchUp(week, { from, leaveOut });
  const hasChosen = leaveOut.length >= tooMany.length;
  const changeStart = () => {
    setStartsToday(!startsToday);
    setChosen(null);
  };
  return (
    <>
      <DialogTitle id="catch-up-title">New order for this week</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2, gridTemplateColumns: "minmax(0, 1fr)" }}>
        {isLate && (
          <Box>
            <Typography>{startsToday ? "This starts today." : "It is late, so this starts tomorrow."}</Typography>
            <Button onClick={changeStart} sx={{ ml: -2.5 }}>
              {startsToday ? "Start tomorrow" : "Start today instead"}
            </Button>
          </Box>
        )}
        {tooMany.length > 0 && <Keep week={week} from={from} tooMany={tooMany.length} leaveOut={leaveOut} nameOf={nameOf} onChange={setChosen} />}
        <Box>
          {/* Always there, so that screen readers hear it when the text comes. */}
          <Typography role="status" sx={{ "&:not(:empty)": { mb: 2 } }}>
            {!hasChosen && `Untick ${tooMany.length - leaveOut.length} more.`}
            {hasChosen && leftovers.length > 0 && noDayLeftText(leftovers, nameOf)}
          </Typography>
          {hasChosen && <MoveList moves={moves} week={week} nameOf={nameOf} />}
        </Box>
        <Typography sx={{ color: "text.secondary" }}>Next week goes back to normal.</Typography>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onBack}>Back</Button>
        <Button variant="contained" disabled={!hasChosen} onClick={() => onUse(days)}>
          Use this order
        </Button>
      </DialogActions>
    </>
  );
}

function MoveList({ moves, week, nameOf }: Pick<NewOrderProps, "week" | "nameOf"> & { moves: { session: Session; to: number }[] }) {
  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, borderRadius: 3, bgcolor: "surface.control" }}>
      {moves.map((move) => {
        const was = wasText(move, week);
        return (
          <Box key={`${move.session.day}-${move.session.index}`} component="li" sx={{ display: "flex", alignItems: "center", gap: 2, px: 2, py: 1, "& + &": { borderTop: 1, borderColor: "divider" } }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{nameOf(move.session.routineId)}</Typography>
              <Typography variant="body2" sx={{ color: "text.secondary", "&::first-letter": { textTransform: "uppercase" } }}>
                {was || "as planned"}
              </Typography>
            </Box>
            <Typography sx={{ fontWeight: was ? 600 : 400, "&::first-letter": { textTransform: "uppercase" } }}>{whenText(move.to, week.today)}</Typography>
          </Box>
        );
      })}
    </Box>
  );
}

interface KeepProps extends Pick<NewOrderProps, "week" | "nameOf"> {
  from: number;
  tooMany: number;
  leaveOut: Place[];
  onChange(places: Place[]): void;
}

/** Lets the person say which sessions to keep when the week is too short for all of them. */
function Keep({ week, from, tooMany, leaveOut, nameOf, onChange }: KeepProps) {
  const open = week.sessions.filter((s) => s.status !== "done");
  const isOut = (s: Place) => leaveOut.some((place) => isSamePlace(place, s));
  const toggle = (s: Place) => onChange(isOut(s) ? leaveOut.filter((place) => !isSamePlace(place, s)) : [...leaveOut, s]);
  return (
    <FormControl component="fieldset">
      <FormLabel component="legend" sx={{ color: "text.primary", "&.Mui-focused": { color: "text.primary" } }}>
        {tooManyText({ sessions: open.length, tooMany, daysLeft: DAYS_IN_WEEK - from })}
      </FormLabel>
      {open.map((s) => (
        <FormControlLabel
          key={`${s.day}-${s.index}`}
          control={<Checkbox checked={!isOut(s)} onChange={() => toggle(s)} />}
          label={`${nameOf(s.routineId)}, ${dayName(s.day)}`}
          sx={{ minHeight: 48 }}
        />
      ))}
    </FormControl>
  );
}
