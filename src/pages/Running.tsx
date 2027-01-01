import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useMemo } from "react";
import { Link } from "react-router";
import { Group } from "@/components/Group";
import { EmptyState, Page, Section } from "@/components/Page";
import { ProgressDetail } from "@/components/ProgressDetail";
import { SUMS } from "@/lib/figures";
import type { Period } from "@/lib/periods";
import { useTraining } from "@/lib/progress";
import { statsFor } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { isRun, RUNNING, totalsOf, within, type RunningPlace, type Session } from "@/lib/totals";

const PLACES: { place: RunningPlace; name: string }[] = [
  { place: "outdoor", name: "Outdoors" },
  { place: "treadmill", name: "Treadmill" },
];
const isAt = (place: RunningPlace) => {
  const ids: readonly string[] = RUNNING[place];
  return ({ exerciseId }: Session) => ids.includes(exerciseId);
};

/** All running together, whichever exercise it was logged as. */
export function Running() {
  const { exerciseOf } = useStore();
  const { sessions } = useTraining();
  const ever = useMemo(() => sessions.filter(isRun), [sessions]);
  const stats = useMemo(() => statsFor("distance_duration", RUNNING.outdoor[0], ever), [ever]);
  if (!ever.length) return <NoRuns />;
  return (
    <ProgressDetail title="Running" stats={stats} ever={ever} what="runs" sessionsTitle="Every run" nameOf={({ exerciseId }) => exerciseOf(exerciseId).name}>
      {(period) => <Places ever={ever} period={period} />}
    </ProgressDetail>
  );
}

function NoRuns() {
  return (
    <Page title="Running" back="/progress">
      <EmptyState
        title="No runs yet"
        action={
          <Button size="large" variant="contained" component={Link} to="/">
            Go to today
          </Button>
        }
      >
        <Typography>Runs outdoors and on a treadmill add up here.</Typography>
      </EmptyState>
    </Page>
  );
}

/** How the distance of the period splits between outdoors and the treadmill. Only for people who do both. */
function Places({ ever, period }: { ever: Session[]; period: Period }) {
  const { settings } = useStore();
  const now = within(ever, period);
  const isMixed = PLACES.every(({ place }) => ever.some(isAt(place)));
  if (!isMixed || !now.length) return null;
  const whole = totalsOf(now).distanceM;
  return (
    <Section title="Where you ran">
      <Group>
        {PLACES.map(({ place, name }) => {
          const { outings, distanceM } = totalsOf(now.filter(isAt(place)));
          return (
            <Box key={place} component="li" sx={{ px: 2, py: 1.5 }}>
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 1 }}>
                <Typography variant="h3" component="p">
                  {name}
                </Typography>
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  {outings} {outings === 1 ? "run" : "runs"}
                </Typography>
                <Typography variant="numeralS" sx={{ ml: "auto" }}>
                  {SUMS.distance.format(distanceM, settings)}
                </Typography>
              </Box>
              <Share of={whole ? distanceM / whole : 0} />
            </Box>
          );
        })}
      </Group>
    </Section>
  );
}

const Share = ({ of }: { of: number }) => (
  <Box aria-hidden sx={{ mt: 1, height: 8, borderRadius: 999, bgcolor: "surface.control" }}>
    <Box sx={{ width: `${of * 100}%`, height: "100%", borderRadius: 999, bgcolor: "chart.line" }} />
  </Box>
);
