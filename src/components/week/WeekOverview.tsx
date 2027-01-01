import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";
import { Group } from "@/components/Group";
import { useWeek } from "@/lib/useWeek";
import { dayStateOf, type AgendaItem } from "@/lib/week";
import { DAY_NAMES, listNames } from "@/lib/weekText";
import { DayMarker, STATE_TEXT } from "./DayMarker";
import { todayEdge, WEEK_PATH } from "./layout";

const isDone = (item: AgendaItem) => item.status === "done";

/** "2 of 4 sessions done". Without a plan there is nothing to be short of. */
function progressText(agenda: AgendaItem[][], hasPlan: boolean): string {
  const items = agenda.flat();
  const done = items.filter(isDone).length;
  if (hasPlan) return `${done} of ${items.length} ${items.length === 1 ? "session" : "sessions"} done`;
  return `${done} ${done === 1 ? "workout" : "workouts"} this week`;
}

/** The week in one line, for phones. The whole strip opens the week. */
export function WeekStrip() {
  const { agenda, week, hasPlan } = useWeek();
  return (
    <ButtonBase
      component={Link}
      to={WEEK_PATH}
      aria-label={`Your week, ${progressText(agenda, hasPlan)}`}
      sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", width: "100%", minHeight: 64, py: 0.5, borderRadius: 3 }}
    >
      {agenda.map((items, day) => {
        const isToday = day === week.today;
        return (
          <Box key={day} sx={{ display: "grid", justifyItems: "center", gap: 0.75 }}>
            <Typography sx={{ fontSize: "0.75rem", lineHeight: 1.3, fontWeight: isToday ? 700 : 600, color: isToday ? "text.primary" : "text.secondary" }}>{DAY_NAMES[day]!.charAt(0)}</Typography>
            <DayMarker items={items} isToday={isToday} />
          </Box>
        );
      })}
    </ButtonBase>
  );
}

/** The week as seven lines with names, for wide screens. */
export function WeekList() {
  const { agenda, week, hasPlan, titleOf } = useWeek();
  return (
    <Box component="section" aria-labelledby="week-list">
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1, minHeight: 48 }}>
        <Box>
          <Typography id="week-list" variant="h2">
            Your week
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {progressText(agenda, hasPlan)}
          </Typography>
        </Box>
        <Button component={Link} to={WEEK_PATH}>
          {hasPlan ? "Change" : "Plan it"}
        </Button>
      </Box>
      <Group>
        {agenda.map((items, day) => (
          <WeekRow key={day} day={day} items={items} isToday={day === week.today} titleOf={titleOf} />
        ))}
      </Group>
    </Box>
  );
}

function WeekRow({ day, items, isToday, titleOf }: { day: number; items: AgendaItem[]; isToday: boolean; titleOf(item: AgendaItem): string }) {
  const state = dayStateOf(items);
  return (
    <Box
      component="li"
      aria-current={isToday ? "date" : undefined}
      sx={{ display: "grid", gridTemplateColumns: "32px 6.5rem minmax(0, 1fr) auto", alignItems: "center", gap: 1.5, minHeight: 56, px: 2, py: 1, ...(isToday && todayEdge) }}
    >
      <DayMarker items={items} isToday={isToday} />
      <Typography sx={{ fontWeight: isToday ? 700 : 400, color: isToday ? "text.primary" : "text.secondary" }}>{DAY_NAMES[day]}</Typography>
      <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{items.length > 0 && listNames(items.map(titleOf))}</Typography>
      <Typography variant="body2" sx={{ color: "text.secondary", "&::first-letter": { textTransform: "uppercase" } }}>
        {isToday && state === "planned" ? "today" : STATE_TEXT[state]}
      </Typography>
    </Box>
  );
}
