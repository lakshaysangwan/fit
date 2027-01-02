import AddIcon from "@mui/icons-material/AddRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Link } from "react-router";
import type { Routine } from "@shared/schemas";
import { Group } from "@/components/Group";
import { EmptyState, Page } from "@/components/Page";
import { RoutineBadge } from "@/components/RoutineBadge";
import { RoutineMenu } from "@/components/RoutineMenu";
import { ROUTINES_PATH, WEEK_PATH } from "@/components/week/layout";
import { exerciseCount } from "@/components/week/TodayCards";
import { useStore } from "@/lib/store";
import type { Saved } from "@/lib/training";
import { rowAction } from "@/theme";

const FROM_HERE = { from: ROUTINES_PATH };

/** Every routine of this person, to see, make, edit and delete. */
export function Routines() {
  const { routines } = useStore();
  const add = (
    <Button variant="contained" startIcon={<AddIcon />} component={Link} to={`${ROUTINES_PATH}/new`} state={FROM_HERE} sx={{ px: 2 }}>
      New routine
    </Button>
  );
  return (
    <Page title="Routines" back={WEEK_PATH} action={routines.length > 0 && add}>
      <Typography sx={{ color: "text.secondary" }}>A routine is a list of exercises you do in one workout.</Typography>
      {routines.length > 0 ? (
        <Group label="Your routines">
          {routines.map((routine) => (
            <RoutineRow key={routine.id} routine={routine} />
          ))}
        </Group>
      ) : (
        <EmptyState title="No routines yet" action={add}>
          Make one from the exercises you like to do together, such as Push or Legs.
        </EmptyState>
      )}
    </Page>
  );
}

function RoutineRow({ routine }: { routine: Saved<Routine> }) {
  const { exerciseOf } = useStore();
  const { id, name, items } = routine;
  return (
    <Box component="li" sx={{ display: "flex", alignItems: "center", pr: 0.5 }}>
      <ButtonBase
        component={Link}
        to={`${ROUTINES_PATH}/${id}`}
        state={FROM_HERE}
        sx={{ ...rowAction, flex: 1, minWidth: 0, minHeight: 72, justifyContent: "flex-start", gap: 2, textAlign: "left" }}
      >
        <RoutineBadge />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h3" component="h2" sx={{ overflowWrap: "anywhere" }}>
            {name}
          </Typography>
          <Typography variant="body2">{exerciseCount(items.length)}</Typography>
          {items.length > 0 && (
            <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
              {items.map((item) => exerciseOf(item.exerciseId).name).join(", ")}
            </Typography>
          )}
        </Box>
      </ButtonBase>
      <RoutineMenu routine={routine} from={ROUTINES_PATH} />
    </Box>
  );
}
