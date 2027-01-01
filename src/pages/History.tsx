import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import NativeSelect from "@mui/material/NativeSelect";
import OutlinedInput from "@mui/material/OutlinedInput";
import Typography from "@mui/material/Typography";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { AddPastWorkout } from "@/components/AddPastWorkout";
import { Group } from "@/components/Group";
import { ListDetail } from "@/components/ListDetail";
import { EmptyState, Page, Section } from "@/components/Page";
import { WorkoutRow } from "@/components/WorkoutRow";
import { byMonth, repeatedNames, withName } from "@/lib/historyList";
import { useSheet } from "@/lib/hooks";
import { useStore } from "@/lib/store";

const ALL = "";
/** Two years of rows take seconds to draw on a slow phone. */
const MONTHS_AT_ONCE = 3;

export function History() {
  const { finished } = useStore();
  const adding = useSheet("add-past");
  const [newest] = finished;
  return (
    <>
      <ListDetail list={newest ? <WorkoutList onAdd={adding.show} /> : <NothingYet onAdd={adding.show} />} newest={newest && `/history/${newest.id}`} />
      <AddPastWorkout open={adding.open} onClose={adding.hide} />
    </>
  );
}

function NothingYet({ onAdd }: { onAdd(): void }) {
  return (
    <Page title="History">
      <EmptyState
        title="No workouts yet"
        action={
          <Box sx={{ display: "grid", gap: 1 }}>
            <Button size="large" variant="contained" component={Link} to="/">
              Start your first workout
            </Button>
            <Button onClick={onAdd}>Add a past workout</Button>
          </Box>
        }
      >
        <Typography>Every workout you finish is kept here.</Typography>
      </EmptyState>
    </Page>
  );
}

function WorkoutList({ onAdd }: { onAdd(): void }) {
  const { finished, routines } = useStore();
  const [name, setName] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [monthCount, setMonthCount] = useState(MONTHS_AT_ONCE);
  const names = useMemo(() => repeatedNames(finished, routines), [finished, routines]);
  // The chosen name can disappear, for example when its routine is renamed.
  const shownName = names.some((each) => each.name === name) ? name : null;
  const months = useMemo(() => byMonth(withName(finished, routines, shownName)), [finished, routines, shownName]);
  const first = Math.max(0, months.findIndex((month) => month.name === from));
  const end = first + monthCount;
  const startAt = (month: string) => {
    setFrom(month);
    setMonthCount(MONTHS_AT_ONCE);
  };

  return (
    <Page
      title="History"
      action={
        <Button startIcon={<AddIcon />} aria-label="Add a past workout" onClick={onAdd}>
          Add
        </Button>
      }
    >
      {(names.length > 1 || months.length > 1) && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {names.length > 1 && (
            <Choice label="Which workouts to show" value={shownName ?? ALL} onChange={(value) => setName(value || null)}>
              <option value={ALL}>All workouts</option>
              {names.map(({ name: each, count }) => (
                <option key={each} value={each}>
                  {each} ({count})
                </option>
              ))}
            </Choice>
          )}
          {months.length > 1 && (
            <Choice label="Go to a month" value={months[first]!.name} onChange={startAt}>
              {months.map((month) => (
                <option key={month.name} value={month.name}>
                  {month.name}
                </option>
              ))}
            </Choice>
          )}
        </Box>
      )}
      {months.slice(first, end).map((month) => (
        <Section key={month.name} title={month.name}>
          <Group>
            {month.workouts.map((workout) => (
              <WorkoutRow key={workout.id} workout={workout} />
            ))}
          </Group>
        </Section>
      ))}
      {end < months.length && <Button onClick={() => setMonthCount(monthCount + MONTHS_AT_ONCE)}>Show earlier workouts</Button>}
    </Page>
  );
}

interface ChoiceProps {
  label: string;
  value: string;
  onChange(value: string): void;
  children: ReactNode;
}

/** The phone's own list to choose from, which stays easy to use with two years of months in it. */
function Choice({ label, value, onChange, children }: ChoiceProps) {
  return (
    <NativeSelect value={value} onChange={(event) => onChange(event.target.value)} input={<OutlinedInput />} inputProps={{ "aria-label": label }} sx={{ flex: "1 1 8.5rem", minWidth: 0, minHeight: 48, bgcolor: "background.paper", "& select": { py: 1.25 } }}>
      {children}
    </NativeSelect>
  );
}
