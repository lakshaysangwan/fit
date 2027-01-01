import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { useMemo } from "react";
import { Link, NavLink } from "react-router";
import { Figure } from "@/components/Figure";
import { Group } from "@/components/Group";
import { ListDetail } from "@/components/ListDetail";
import { EmptyState, Page, Section } from "@/components/Page";
import { PeriodControl } from "@/components/PeriodControl";
import { RecordMark } from "@/components/RecordMark";
import { RowLink } from "@/components/RowLink";
import { Sparkline } from "@/components/Sparkline";
import { StatsPanel } from "@/components/StatsPanel";
import { formatAgo } from "@/lib/dates";
import { amountOf, countOf, realBest, SUMS, unbroken } from "@/lib/figures";
import { inPeriod, type Period } from "@/lib/periods";
import { usePeriod, useTraining } from "@/lib/progress";
import { bestId, overallStats, pointsOf, statsFor } from "@/lib/stats";
import { useStore } from "@/lib/store";
import { bestsOf, isRun, totalsOf, within, type Session } from "@/lib/totals";
import { formatMeasure } from "@/lib/training";
import { rowAction } from "@/theme";

/** About a season of one exercise: enough to see a direction, recent enough to matter. */
const LATELY = 12;

export const RUNNING_PATH = "/progress/running";

export function Progress() {
  const { byExercise } = useTraining();
  const [newest] = byExercise.keys();
  return <ListDetail list={newest ? <Overview /> : <NothingYet />} newest={newest && `/progress/${newest}`} />;
}

function NothingYet() {
  return (
    <Page title="Progress">
      <EmptyState
        title="Nothing to compare yet"
        action={
          <Button size="large" variant="contained" component={Link} to="/">
            Start your first workout
          </Button>
        }
      >
        <Typography>After it you see how much you lifted and how far you went, with a chart for each exercise.</Typography>
      </EmptyState>
    </Page>
  );
}

function Overview() {
  const { settings } = useStore();
  const { sessions, byExercise } = useTraining();
  const chosen = usePeriod("month");
  const stats = useMemo(() => overallStats(sessions), [sessions]);
  const runs = useMemo(() => sessions.filter(isRun), [sessions]);
  const { trained, others } = useMemo(() => {
    const all = [...byExercise].map(([id, ever]) => ({ id, ever, now: within(ever, chosen.period) }));
    return { trained: all.filter(({ now }) => now.length > 0), others: all.filter(({ now }) => now.length === 0) };
  }, [byExercise, chosen.period]);
  return (
    <Page title="Progress">
      <PeriodControl chosen={chosen} />
      <StatsPanel stats={stats} ever={sessions} chosen={chosen} units={settings} what="workouts" />
      {runs.length > 0 && <RunningCard ever={runs} period={chosen.period} />}
      {trained.length > 0 && (
        <Section title={`Exercises ${inPeriod(chosen.period)}`}>
          <Group>
            {trained.map(({ id, ever, now }) => (
              <ExerciseRow key={id} ever={ever} now={now} />
            ))}
          </Group>
        </Section>
      )}
      {others.length > 0 && (
        <Section title="Other exercises">
          <Group>
            {others.map(({ id, ever }) => (
              <ExerciseRow key={id} ever={ever} now={[]} />
            ))}
          </Group>
        </Section>
      )}
    </Page>
  );
}

/** What an exercise did in the period, and on the right the best that was really done. */
function ExerciseRow({ ever, now }: { ever: Session[]; now: Session[] }) {
  const { exerciseOf, settings } = useStore();
  const { records } = useTraining();
  const { exerciseId, metric, at } = ever[0]!;
  const totals = totalsOf(now);
  const best = realBest(bestsOf(ever), metric, settings);
  const shownBest = best?.measure;
  const lately = useMemo(() => {
    const stat = statsFor(metric, exerciseId, ever).find(({ id }) => shownBest && id === bestId(shownBest));
    return stat ? pointsOf(ever, stat).slice(-LATELY).map(({ value }) => value) : [];
  }, [ever, metric, exerciseId, shownBest]);
  const hasRecord = now.some(({ workout }) => records.get(workout.id)?.some((record) => record.exerciseId === exerciseId));
  return (
    <RowLink to={`/progress/${exerciseId}`}>
      <Box sx={{ flex: "1 1 8.25rem", minWidth: 0 }}>
        <Typography variant="h3" component="p">
          {exerciseOf(exerciseId).name}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {now.length ? `${countOf(totals, exerciseId)} · ${amountOf(totals, metric, settings)}` : `Last done ${formatAgo(at)}`}
        </Typography>
      </Box>
      {best && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, ml: "auto" }}>
          <Sparkline values={lately} />
          <Box sx={{ minWidth: "4.25rem", textAlign: "right", whiteSpace: "nowrap" }}>
            <Typography variant="numeralS" component="p">
              {best.text}
            </Typography>
            {/* Beside the shorter of the two lines, so that a record never pushes the row onto another line. */}
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
              {hasRecord && <RecordMark />}
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {best.label}
              </Typography>
            </Box>
          </Box>
        </Box>
      )}
    </RowLink>
  );
}

/** All runs of the period together, outdoors and on a treadmill. */
function RunningCard({ ever, period }: { ever: Session[]; period: Period }) {
  const { settings } = useStore();
  const now = useMemo(() => within(ever, period), [ever, period]);
  const totals = totalsOf(now);
  const { distance, topSpeed } = bestsOf(now);
  const details = [
    totals.pace !== null && `Average ${formatMeasure(totals.pace, "pace", settings)}`,
    distance !== undefined && `Longest ${formatMeasure(distance, "distance", settings)}`,
    topSpeed !== undefined && `Top ${formatMeasure(topSpeed, "topSpeed", settings)}`,
  ].flatMap((detail) => (detail ? [unbroken(detail)] : []));
  return (
    <Card>
      <ButtonBase component={NavLink} to={RUNNING_PATH} sx={{ ...rowAction, display: "block", width: "100%", py: 1.5, textAlign: "left", color: "text.primary", "&.active": { boxShadow: (theme) => `inset 0 0 0 2px ${theme.vars!.palette.primary.main}` } }}>
        <Typography variant="h3" component="h2">
          Running
        </Typography>
        {now.length ? (
          <>
            <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 3, rowGap: 1, mt: 1 }}>
              <Figure label="Distance" value={SUMS.distance.format(totals.distanceM, settings)} />
              <Figure label="Runs" value={SUMS.outings.format(totals.outings, settings)} />
            </Box>
            <Typography variant="body2" sx={{ mt: 1, color: "text.secondary" }}>
              {details.join(" · ")}
            </Typography>
          </>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            No runs {inPeriod(period)}. Last one {formatAgo(ever[0]!.at)}.
          </Typography>
        )}
      </ButtonBase>
    </Card>
  );
}
