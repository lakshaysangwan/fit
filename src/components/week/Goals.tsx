import ChevronIcon from "@mui/icons-material/ChevronRightRounded";
import RunIcon from "@mui/icons-material/DirectionsRunRounded";
import FitnessIcon from "@mui/icons-material/FitnessCenterRounded";
import HomeIcon from "@mui/icons-material/HomeRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useStartWorkout } from "@/lib/start";
import { useStore } from "@/lib/store";
import { GOALS, WEEK_CHOICES, type Goal } from "@/lib/templates";
import { WIDE } from "@/theme";
import { START_PATH, WEEK_PATH } from "./layout";

const ICONS: Record<Goal, ReactNode> = {
  weights: <FitnessIcon />,
  running: <RunIcon />,
  both: (
    <>
      <FitnessIcon />
      <RunIcon />
    </>
  ),
  home: <HomeIcon />,
};

/** An answer with a single week to offer goes straight to it. */
function pathFor(goal: Goal): string {
  const [first, ...others] = WEEK_CHOICES.filter((choice) => choice.goal === goal);
  return others.length || !first ? `${START_PATH}?goal=${goal}` : `${START_PATH}/${first.id}`;
}

function GoalCard({ id, name, about }: (typeof GOALS)[number]) {
  return (
    <Card component="li">
      <CardActionArea
        component={Link}
        to={pathFor(id)}
        sx={{ display: "flex", flexDirection: { xs: "row", [WIDE]: "column" }, alignItems: { xs: "center", [WIDE]: "flex-start" }, justifyContent: "flex-start", gap: 2, height: "100%", minHeight: 80, p: { xs: 2, [WIDE]: 3 } }}
      >
        <Box sx={{ flexShrink: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 0.5, minWidth: 48, height: 48, px: 1.5, borderRadius: 999, bgcolor: "tonal.main", color: "tonal.contrastText" }}>{ICONS[id]}</Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h2" component="h3">
            {name}
          </Typography>
          <Typography sx={{ color: "text.secondary" }}>{about}</Typography>
        </Box>
        <ChevronIcon sx={{ color: "text.secondary", display: { [WIDE]: "none" } }} />
      </CardActionArea>
    </Card>
  );
}

/** The first thing a new person sees: one question, and two ways around it. */
export function GoalQuestion() {
  const { active } = useStore();
  const { startEmpty, startRun } = useStartWorkout();
  return (
    <>
      <Box>
        <Typography variant="h2">What do you want to do?</Typography>
        <Typography sx={{ color: "text.secondary" }}>You get a week with a workout for each training day. Everything in it can be changed.</Typography>
      </Box>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
        {GOALS.map((goal) => (
          <GoalCard key={goal.id} {...goal} />
        ))}
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
        <Button variant="outlined" component={Link} to={`${WEEK_PATH}?scope=every`}>
          Build my own week
        </Button>
        {!active && (
          <>
            <Button variant="outlined" onClick={() => void startEmpty()}>
              Just log a workout
            </Button>
            <Button variant="outlined" onClick={() => void startRun()}>
              Log a run
            </Button>
          </>
        )}
      </Box>
    </>
  );
}
